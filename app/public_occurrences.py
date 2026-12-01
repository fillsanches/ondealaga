import os
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import BaseModel

from app.domain.address_profiles import enabled_search_countries
from app.domain.coverage import CoverageStatus, classify_coverage
from app.domain.occurrence_period import OccurrencePeriod, occurrence_period
from app.domain.proposals import OccurrenceOrigin
from app.infrastructure.database import public_engine
from app.infrastructure.public_occurrences import (
    get_locality,
    list_coverage_intervals,
    list_public_occurrences,
    search_localities,
    search_places,
    summarize_public_occurrences,
)

MAX_BIGINT = 2**63 - 1
router = APIRouter()


class LocalityResponse(BaseModel):
    id: int
    name: str
    country_code: str
    subdivision_code: str | None


class PlaceResponse(LocalityResponse):
    location_label: str | None = None


class EvidenceResponse(BaseModel):
    source: str
    original_url: str
    published_on: date | None


class OccurrenceResponse(BaseModel):
    id: int
    event_type: str
    origin: OccurrenceOrigin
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
    latest_published_at: datetime | None
    items: list[OccurrenceResponse]
    next_after_id: int | None


class OccurrenceGroup(BaseModel):
    subdivision_code: str | None
    locality_id: int | None
    locality_name: str | None
    total: int


def query_period(
    year: int, month: int | None, end_year: int | None, end_month: int | None
) -> OccurrencePeriod:
    try:
        return occurrence_period(year, month, end_year, end_month)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get("/occurrence-summary")
def get_occurrence_summary(
    country: Annotated[str, Query(pattern=r"^[A-Z]{2}$")],
    year: Annotated[int, Query(ge=1, le=9999)],
    subdivision: Annotated[str | None, Query(pattern=r"^[A-Z0-9-]{1,16}$")] = None,
    month: Annotated[int | None, Query(ge=1, le=12)] = None,
    end_year: Annotated[int | None, Query(ge=1, le=9999)] = None,
    end_month: Annotated[int | None, Query(ge=1, le=12)] = None,
) -> list[OccurrenceGroup]:
    period = query_period(year, month, end_year, end_month)
    with public_engine().connect() as connection:
        return [
            OccurrenceGroup.model_validate(dict(row))
            for row in summarize_public_occurrences(
                connection, country, subdivision, period
            )
        ]


def configured_search_countries() -> list[str]:
    return enabled_search_countries(
        os.getenv("SEARCH_PRIMARY_COUNTRY", "BR"),
        os.getenv("SEARCH_COUNTRIES", ""),
    )


def search_scope(country: str | None) -> list[str]:
    countries = configured_search_countries()
    if country is None:
        return countries
    if country not in countries:
        raise HTTPException(status_code=422, detail="País não habilitado para busca.")
    return [country]


@router.get("/localities")
def find_localities(
    name: Annotated[str, Query(min_length=2, max_length=100)],
    country: Annotated[str | None, Query(pattern=r"^[A-Z]{2}$")] = None,
) -> list[LocalityResponse]:
    term = name.strip()
    if len(term) < 2:
        raise HTTPException(
            status_code=422, detail="Informe pelo menos dois caracteres."
        )
    countries = search_scope(country)
    with public_engine().connect() as connection:
        return [
            LocalityResponse.model_validate(dict(row))
            for row in search_localities(connection, term, countries)
        ]


@router.get("/places")
def find_places(
    q: Annotated[str, Query(min_length=2, max_length=100)],
    country: Annotated[str | None, Query(pattern=r"^[A-Z]{2}$")] = None,
) -> list[PlaceResponse]:
    countries = search_scope(country)
    parts = [part.strip() for part in q.split(",") if part.strip()]
    if not parts or len(",".join(parts)) < 2:
        return []
    city = ""
    if len(parts) > 1 and not parts[-1].rstrip(".").isdigit():
        city = parts.pop()
    with public_engine().connect() as connection:
        localities = (
            search_localities(connection, parts[0], countries)
            if len(parts) == 1 and not city
            else []
        )
        places = search_places(connection, parts, city, countries)
    results = [*localities, *places][:20]
    return [PlaceResponse.model_validate(dict(row)) for row in results]


@router.get("/localities/{locality_id}/occurrences")
def get_occurrences(
    locality_id: Annotated[int, Path(ge=1, le=MAX_BIGINT)],
    year: Annotated[int, Query(ge=1, le=9999)],
    month: Annotated[int | None, Query(ge=1, le=12)] = None,
    end_year: Annotated[int | None, Query(ge=1, le=9999)] = None,
    end_month: Annotated[int | None, Query(ge=1, le=12)] = None,
    after_id: Annotated[int, Query(ge=0, le=MAX_BIGINT)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    place: Annotated[str, Query(max_length=500)] = "",
) -> OccurrencePage:
    period = query_period(year, month, end_year, end_month)
    starts_on, ends_on = period.starts_on, period.ends_on

    with public_engine().connect() as connection:
        locality = get_locality(connection, locality_id)
        if locality is None:
            raise HTTPException(status_code=404, detail="Localidade não encontrada.")
        intervals = list_coverage_intervals(connection, locality_id, starts_on, ends_on)
        total, latest_published_at, rows = list_public_occurrences(
            connection,
            locality_id,
            starts_on.year,
            period.first_month,
            end_year=ends_on.year,
            end_month=period.last_month,
            after_id=after_id,
            limit=limit + 1,
            place=place.strip(),
            country_code=locality["country_code"],
        )

    items = [OccurrenceResponse.model_validate(dict(row)) for row in rows[:limit]]
    return OccurrencePage(
        locality=LocalityResponse.model_validate(dict(locality)),
        starts_on=starts_on,
        ends_on=ends_on,
        coverage=classify_coverage(starts_on, ends_on, intervals),
        total=total,
        latest_published_at=latest_published_at,
        items=items,
        next_after_id=items[-1].id if len(rows) > limit else None,
    )
