from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import AnyHttpUrl, BaseModel, Field, StringConstraints

from app.auth import session_account
from app.domain.proposals import OccurrenceProposal
from app.infrastructure.accounts import account_engine
from app.infrastructure.community_reports import (
    ReportLimitReached,
    store_community_report,
)

router = APIRouter(prefix="/api/community", tags=["community"])
NO_CACHE = {"Cache-Control": "no-store"}


class CommunityReport(BaseModel):
    request_id: UUID
    locality_id: int = Field(ge=1, le=9_223_372_036_854_775_807)
    event_type: Literal["flood", "inundation", "flash_flood"]
    year: int | None = Field(default=None, ge=1, le=9999)
    month: int | None = Field(default=None, ge=1, le=12)
    day: int | None = Field(default=None, ge=1, le=31)
    scope: Literal[
        "municipality", "address", "street_segment", "street_unknown", "whole_street"
    ]
    location: (
        Annotated[
            str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)
        ]
        | None
    ) = None
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=10, max_length=2000)
    ]
    evidence_url: AnyHttpUrl | None = None


@router.post("/reports", status_code=201)
def submit_report(
    report: CommunityReport, request: Request, response: Response
) -> dict:
    response.headers.update(NO_CACHE)
    account = session_account(request)
    if account is None:
        raise HTTPException(401, "Sign in required", headers=NO_CACHE)
    if request.headers.get("origin") != request.app.state.auth_settings.origin:
        raise HTTPException(403, "Origin not allowed", headers=NO_CACHE)
    requires_location = report.scope != "municipality"
    if requires_location != bool(report.location):
        raise HTTPException(
            422, "Location does not match the submitted scope", headers=NO_CACHE
        )
    if report.evidence_url and (
        report.evidence_url.username is not None
        or report.evidence_url.password is not None
        or len(str(report.evidence_url)) > 2048
    ):
        raise HTTPException(422, "Invalid evidence URL", headers=NO_CACHE)
    try:
        proposal = OccurrenceProposal(
            report.locality_id,
            report.event_type,
            report.year,
            report.month,
            report.day,
            report.location,
            origin="community",
        )
    except ValueError as error:
        raise HTTPException(422, str(error), headers=NO_CACHE) from error
    try:
        with account_engine().begin() as connection:
            proposal_id = store_community_report(
                connection,
                proposal,
                account.id,
                report.request_id,
                report.scope,
                report.description,
                str(report.evidence_url) if report.evidence_url else None,
            )
    except ReportLimitReached as error:
        raise HTTPException(429, "Report limit reached", headers=NO_CACHE) from error
    if proposal_id is None:
        raise HTTPException(404, "Municipality not found", headers=NO_CACHE)
    return {"proposal_id": proposal_id}
