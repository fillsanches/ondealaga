from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from pydantic import BaseModel, StringConstraints

from app.application.editorial_review import decide_proposal
from app.auth import session_account
from app.domain.editorial_review import ReviewOutcome
from app.import_regional_data import validate_municipality
from app.infrastructure.accounts import SessionAccount, account_engine
from app.infrastructure.editorial_review import PostgresReviewStore
from app.infrastructure.ingestion_runs import enqueue_run, list_runs
from app.infrastructure.proposals import get_proposal, list_pending_proposals

router = APIRouter(prefix="/api/editorial", tags=["editorial"], include_in_schema=False)
NO_CACHE = {"Cache-Control": "no-store"}
ProposalId = Annotated[int, Path(ge=1, le=9_223_372_036_854_775_807)]


def require_editor(request: Request, response: Response) -> SessionAccount:
    response.headers.update(NO_CACHE)
    account = session_account(request)
    if account is None:
        raise HTTPException(401, "Sign in required", headers=NO_CACHE)
    if not account.can_review:
        raise HTTPException(403, "Editorial access required", headers=NO_CACHE)
    return account


Editor = Annotated[SessionAccount, Depends(require_editor)]


class Decision(BaseModel):
    outcome: ReviewOutcome
    reason: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]


class RunRequest(BaseModel):
    connector: Literal["ibge", "atlas"]
    region: Literal["norte", "nordeste", "sudeste", "sul", "centro-oeste"]
    municipality: str | None = None


def require_origin(request: Request) -> None:
    if request.headers.get("origin") != request.app.state.auth_settings.origin:
        raise HTTPException(403, "Origin not allowed", headers=NO_CACHE)


@router.post("/runs", status_code=202)
def request_run(job: RunRequest, request: Request, _: Editor) -> dict:
    require_origin(request)
    try:
        validate_municipality(job.region, job.municipality)
        if job.connector == "ibge" and job.municipality is not None:
            raise ValueError("O catálogo IBGE é importado por região.")
    except ValueError as error:
        raise HTTPException(422, str(error), headers=NO_CACHE) from error
    with account_engine().begin() as connection:
        run_id = enqueue_run(connection, job.connector, job.region, job.municipality)
    return {"run_id": run_id}


@router.get("/runs")
def recent_runs(_: Editor) -> list:
    with account_engine().connect() as connection:
        return [dict(run) for run in list_runs(connection)]


@router.get("/proposals")
def pending_proposals(
    _: Editor, after_id: Annotated[int, Query(ge=0, le=9_223_372_036_854_775_807)] = 0
) -> list:
    with account_engine().connect() as connection:
        return [
            dict(proposal)
            for proposal in list_pending_proposals(connection, after_id=after_id)
        ]


@router.get("/proposals/{proposal_id}")
def proposal_detail(proposal_id: ProposalId, _: Editor) -> dict:
    with account_engine().connect() as connection:
        proposal = get_proposal(connection, proposal_id)
        if proposal is None:
            raise HTTPException(404, "Proposal not found", headers=NO_CACHE)
        return dict(proposal)


@router.post("/proposals/{proposal_id}/decision")
def review(
    proposal_id: ProposalId, decision: Decision, request: Request, editor: Editor
) -> dict:
    require_origin(request)
    try:
        with account_engine().begin() as connection:
            occurrence_id = decide_proposal(
                PostgresReviewStore(connection),
                proposal_id,
                decision.outcome,
                reviewer=f"account:{editor.id}",
                reason=decision.reason,
            )
    except ValueError as error:
        raise HTTPException(
            409, "Proposal cannot be reviewed", headers=NO_CACHE
        ) from error
    return {"occurrence_id": occurrence_id}
