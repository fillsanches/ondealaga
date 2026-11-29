import os
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app import public_occurrences
from app.domain.proposals import OccurrenceProposal
from app.infrastructure.database import database_url
from app.infrastructure.proposals import insert_proposal
from app.main import app


def test_list_occurrences_requires_a_valid_period() -> None:
    with TestClient(app) as client:
        endpoint = "/localities/1/occurrences"
        assert client.get(endpoint).status_code == 422
        assert client.get(f"{endpoint}?year=2026&month=13").status_code == 422


def test_city_site_exposes_the_page_and_demo() -> None:
    with TestClient(app) as client:
        for path in ("/", "/municipios/1", "/demo"):
            response = client.get(path)
            assert response.status_code == 200
            assert '<main id="app"' in response.text
        assert client.get("/assets/query.js").status_code == 200
        assert client.get("/localities?name=a").status_code == 422


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_public_page_filters_dates_and_reports_coverage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            locality_id = connection.execute(
                text(
                    "INSERT INTO localities (name, country_code) "
                    "VALUES ('Public test city', 'BR') RETURNING id"
                )
            ).scalar_one()
            source_id = connection.execute(
                text("INSERT INTO sources (name) VALUES ('Test source') RETURNING id")
            ).scalar_one()
            occurrence_id = connection.execute(
                text(
                    """
                    INSERT INTO occurrences (
                        locality_id, event_type, occurred_year, occurred_month,
                        location, location_precision
                    ) VALUES (
                        :city, 'flood', 2026, 3,
                        ST_SetSRID(ST_MakePoint(-46, -23), 4326)::geography, 'exact'
                    ) RETURNING id
                    """
                ),
                {"city": locality_id},
            ).scalar_one()
            connection.execute(
                text(
                    """
                    INSERT INTO occurrences (locality_id, event_type, occurred_year)
                    VALUES (:city, 'flood', 2026)
                    """
                ),
                {"city": locality_id},
            )
            connection.execute(
                text(
                    """
                    INSERT INTO evidence (occurrence_id, source_id, original_url)
                    VALUES (:occurrence, :source, 'https://example.org/evidence')
                    """
                ),
                {"occurrence": occurrence_id, "source": source_id},
            )
            connection.execute(
                text(
                    """
                    INSERT INTO source_coverages (
                        locality_id, source_id, starts_on, ends_on, reference_url
                    ) VALUES (
                        :city, :source, '2026-02-01', '2026-03-31',
                        'https://example.org/coverage'
                    )
                    """
                ),
                {"city": locality_id, "source": source_id},
            )
            pending = OccurrenceProposal(locality_id, "flood", 2026, 3)
            insert_proposal(connection, pending)
            adapter = SimpleNamespace(connect=lambda: nullcontext(connection))
            monkeypatch.setattr(public_occurrences, "public_engine", lambda: adapter)

            endpoint = f"/localities/{locality_id}/occurrences"
            with TestClient(app) as client:
                cities = client.get("/localities?name=public%20test%20city").json()
                assert any(city["id"] == locality_id for city in cities)
                march = client.get(f"{endpoint}?year=2026&month=3").json()
                assert (march["total"], march["coverage"]) == (1, "full")
                assert march["items"][0]["occurred_day"] is None
                assert march["items"][0]["geometry"] == {
                    "type": "Point",
                    "coordinates": [-46, -23],
                }
                evidence = march["items"][0]["evidence"]
                assert evidence[0]["original_url"] == "https://example.org/evidence"

                full_year = client.get(f"{endpoint}?year=2026&limit=1").json()
                assert (full_year["total"], full_year["coverage"]) == (2, "partial")
                assert full_year["next_after_id"] == occurrence_id
                next_page = client.get(
                    f"{endpoint}?year=2026&limit=1&after_id={occurrence_id}"
                ).json()
                assert next_page["total"] == 2
                assert next_page["items"][0]["occurred_month"] is None
                assert next_page["next_after_id"] is None

                february = client.get(f"{endpoint}?year=2026&month=2").json()
                assert (february["total"], february["coverage"]) == (0, "full")
                april = client.get(f"{endpoint}?year=2026&month=4").json()
                assert (april["total"], april["coverage"]) == (0, "unknown")
                missing_id = public_occurrences.MAX_BIGINT
                missing = client.get(f"/localities/{missing_id}/occurrences?year=2026")
                assert missing.status_code == 404
    finally:
        engine.dispose()
