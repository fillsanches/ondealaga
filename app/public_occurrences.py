from calendar import monthrange
from datetime import date
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import BaseModel
from sqlalchemy import Engine, create_engine

from app.domain.coverage import CoverageStatus, classify_coverage
from app.infrastructure.database import database_url
from app.infrastructure.public_occurrences import (
    get_locality,
    list_coverage_intervals,
    list_public_occurrences,
    search_localities,
)

MAX_BIGINT = 2**63 - 1
router = APIRouter()


class LocalityResponse(BaseModel):
    id: int
    name: str
    country_code: str
    subdivision_code: str | None


class EvidenceResponse(BaseModel):
    source: str
    original_url: str
    published_on: date | None


class OccurrenceResponse(BaseModel):
    id: int
    event_type: str
    occurred_year: int
    occurred_month: int | None
    occurred_day: int | None
    location_label: str | None
    location_precision: str | None
    geometry: dict[str, object] | None
    evidence: list[EvidenceResponse]


class OccurrencePage(BaseModel):
    locality: LocalityResponse
    starts_on: date
    ends_on: date
    coverage: CoverageStatus
    total: int
    items: list[OccurrenceResponse]
    next_after_id: int | None


@lru_cache(maxsize=1)
def public_engine() -> Engine:
    return create_engine(database_url(), isolation_level="REPEATABLE READ")


@router.get("/localities")
def find_localities(
    name: Annotated[str, Query(min_length=2, max_length=100)],
) -> list[LocalityResponse]:
    term = name.strip()
    if len(term) < 2:
        raise HTTPException(
            status_code=422, detail="Informe pelo menos dois caracteres."
        )
    with public_engine().connect() as connection:
        return [
            LocalityResponse.model_validate(dict(row))
            for row in search_localities(connection, term)
        ]


@router.get("/localities/{locality_id}/occurrences")
def get_occurrences(
    locality_id: Annotated[int, Path(ge=1, le=MAX_BIGINT)],
    year: Annotated[int, Query(ge=1, le=9999)],
    month: Annotated[int | None, Query(ge=1, le=12)] = None,
    after_id: Annotated[int, Query(ge=0, le=MAX_BIGINT)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> OccurrencePage:
    first_month = month if month is not None else 1
    last_month = month if month is not None else 12
    starts_on = date(year, first_month, 1)
    ends_on = date(year, last_month, monthrange(year, last_month)[1])

    with public_engine().connect() as connection:
        locality = get_locality(connection, locality_id)
        if locality is None:
            raise HTTPException(status_code=404, detail="Localidade não encontrada.")
        intervals = list_coverage_intervals(connection, locality_id, starts_on, ends_on)
        total, rows = list_public_occurrences(
            connection, locality_id, year, month, after_id=after_id, limit=limit + 1
        )

    items = [OccurrenceResponse.model_validate(dict(row)) for row in rows[:limit]]
    return OccurrencePage(
        locality=LocalityResponse.model_validate(dict(locality)),
        starts_on=starts_on,
        ends_on=ends_on,
        coverage=classify_coverage(starts_on, ends_on, intervals),
        total=total,
        items=items,
        next_after_id=items[-1].id if len(rows) > limit else None,
    )
