import os
from contextlib import nullcontext
from datetime import datetime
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
        assert client.get(f"{endpoint}?year=2026&end_month=3").status_code == 422
        reversed_period = f"{endpoint}?year=2026&month=4&end_year=2026&end_month=3"
        assert client.get(reversed_period).status_code == 422


def test_public_api_serves_the_contract_and_legacy_alias() -> None:
    with TestClient(app) as client:
        assert client.get("/api/localities?name=a").status_code == 422
        assert client.get("/localities?name=a").status_code == 422
        assert client.get("/demo").status_code == 404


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
                    "INSERT INTO localities (name, country_code, subdivision_code) "
                    "VALUES ('Public test city', 'BR', 'SP') RETURNING id"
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
                        location, location_precision, location_label, origin, published_at
                    ) VALUES (
                        :city, 'flood', 2026, 3,
                        ST_SetSRID(ST_MakePoint(-46, -23), 4326)::geography, 'exact',
                        'Rua do Teste, Bairro Exemplo', 'community', '2026-04-01T12:00:00Z'
                    ) RETURNING id
                    """
                ),
                {"city": locality_id},
            ).scalar_one()
            connection.execute(
                text(
                    """
                    INSERT INTO occurrences (
                        locality_id, event_type, occurred_year, published_at
                    )
                    VALUES (:city, 'flood', 2026, '2026-05-01T12:00:00Z')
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

            endpoint = f"/api/localities/{locality_id}/occurrences"
            with TestClient(app) as client:
                cities = client.get("/localities?name=public%20test%20city").json()
                assert any(city["id"] == locality_id for city in cities)
                address = "Rua do Teste, Bairro Exemplo, Public Test City"
                results = client.get("/places", params={"q": address}).json()
                assert [place["location_label"] for place in results] == [
                    "Rua do Teste, Bairro Exemplo"
                ]
                filtered = client.get(
                    endpoint, params={"year": 2026, "place": "Rua do Teste"}
                ).json()
                assert (filtered["total"], filtered["coverage"]) == (1, "partial")
                march = client.get(f"{endpoint}?year=2026&month=3").json()
                assert (march["total"], march["coverage"]) == (1, "full")
                assert march["items"][0]["origin"] == "community"
                assert march["items"][0]["occurred_day"] is None
                assert march["items"][0]["geometry"] == {
                    "type": "Point",
                    "coordinates": [-46, -23],
                }
                evidence = march["items"][0]["evidence"]
                assert evidence[0]["original_url"] == "https://example.org/evidence"

                span = client.get(
                    endpoint,
                    params={"year": 2026, "month": 2, "end_year": 2026, "end_month": 3},
                ).json()
                assert (span["total"], span["coverage"]) == (1, "full")
                assert (span["starts_on"], span["ends_on"]) == (
                    "2026-02-01",
                    "2026-03-31",
                )
                whole_year_span = client.get(
                    endpoint,
                    params={
                        "year": 2026,
                        "month": 1,
                        "end_year": 2026,
                        "end_month": 12,
                    },
                ).json()
                assert whole_year_span["total"] == 2

                full_year = client.get(f"{endpoint}?year=2026&limit=1").json()
                assert (full_year["total"], full_year["coverage"]) == (2, "partial")
                assert full_year["next_after_id"] == occurrence_id
                assert datetime.fromisoformat(full_year["latest_published_at"]) == (
                    datetime.fromisoformat("2026-05-01T12:00:00Z")
                )
                next_page = client.get(
                    f"{endpoint}?year=2026&limit=1&after_id={occurrence_id}"
                ).json()
                assert next_page["total"] == 2
                assert next_page["items"][0]["occurred_month"] is None
                assert next_page["next_after_id"] is None
                assert (
                    next_page["latest_published_at"] == full_year["latest_published_at"]
                )

                summary = "/api/occurrence-summary?country=BR&year=2026"
                assert client.get(summary).json() == [
                    {
                        "subdivision_code": "SP",
                        "locality_id": None,
                        "locality_name": None,
                        "total": 2,
                    }
                ]
                assert client.get(f"{summary}&subdivision=SP&month=3").json() == [
                    {
                        "subdivision_code": "SP",
                        "locality_id": locality_id,
                        "locality_name": "Public test city",
                        "total": 1,
                    }
                ]

                february = client.get(f"{endpoint}?year=2026&month=2").json()
                assert (february["total"], february["coverage"]) == (0, "full")
                assert february["latest_published_at"] is None
                april = client.get(f"{endpoint}?year=2026&month=4").json()
                assert (april["total"], april["coverage"]) == (0, "unknown")
                missing_id = public_occurrences.MAX_BIGINT
                missing = client.get(f"/localities/{missing_id}/occurrences?year=2026")
                assert missing.status_code == 404
    finally:
        engine.dispose()


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_place_search_normalizes_stored_labels_and_queries(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            locality_id = connection.execute(
                text(
                    "INSERT INTO localities (name, country_code, subdivision_code) "
                    "VALUES ('São Paulo', 'BR', 'SP') RETURNING id"
                )
            ).scalar_one()
            original_label = "Av. das Nações Unidas, Pinheiros"
            connection.execute(
                text(
                    """
                    INSERT INTO occurrences (
                        locality_id, event_type, occurred_year, location_label
                    )
                    VALUES (:city, 'flood', 2026, :label)
                    """
                ),
                [
                    {"city": locality_id, "label": label}
                    for label in (
                        original_label,
                        "AVENIDA DAS NACOES UNIDAS - Pinheiros",
                        "R. das Acácias, 25",
                        "Rua das Acácias, 250",
                    )
                ],
            )
            adapter = SimpleNamespace(connect=lambda: nullcontext(connection))
            monkeypatch.setattr(public_occurrences, "public_engine", lambda: adapter)

            with TestClient(app) as client:
                for city in ("São Paulo", "sao  paulo", "SAO PAULO"):
                    localities = client.get("/api/localities", params={"name": city})
                    assert localities.status_code == 200
                    assert localities.json()[0]["name"] == "São Paulo"

                for prefix in ("Av.", "av", "avenida"):
                    address = f"{prefix} das nacoes unidas, Pinheiros, sao paulo"
                    places = client.get("/api/places", params={"q": address})
                    assert places.status_code == 200
                    assert [place["location_label"] for place in places.json()] == [
                        original_label
                    ]

                for prefix in ("r.", "r", "rua"):
                    address = f"{prefix} das acacias, 25"
                    places = client.get("/api/places", params={"q": address})
                    assert places.status_code == 200
                    assert [place["location_label"] for place in places.json()] == [
                        "R. das Acácias, 25"
                    ]

                endpoint = f"/api/localities/{locality_id}/occurrences"
                options = {"year": 2026, "place": original_label}
                items = client.get(endpoint, params=options).json()["items"]
                assert [item["location_label"] for item in items] == [
                    original_label,
                    "AVENIDA DAS NACOES UNIDAS - Pinheiros",
                ]
                options["place"] = "rua das acacias, 25"
                items = client.get(endpoint, params=options).json()["items"]
                assert [item["location_label"] for item in items] == [
                    "R. das Acácias, 25"
                ]
    finally:
        engine.dispose()


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_place_search_uses_the_country_of_each_candidate(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SEARCH_PRIMARY_COUNTRY", "US")
    monkeypatch.setenv("SEARCH_COUNTRIES", "ALL")
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            for country, label in (
                ("BR", "Rua do Carmo"),
                ("US", "123 Main St."),
                ("ES", "C/ Mayor"),
            ):
                locality_id = connection.execute(
                    text(
                        "INSERT INTO localities (name, country_code) "
                        "VALUES ('Villa Exemplo', :country) RETURNING id"
                    ),
                    {"country": country},
                ).scalar_one()
                connection.execute(
                    text(
                        "INSERT INTO occurrences "
                        "(locality_id, event_type, occurred_year, location_label) "
                        "VALUES (:city, 'flood', 2026, :label)"
                    ),
                    {"city": locality_id, "label": label},
                )
            adapter = SimpleNamespace(connect=lambda: nullcontext(connection))
            monkeypatch.setattr(public_occurrences, "public_engine", lambda: adapter)

            with TestClient(app) as client:
                response = client.get(
                    "/api/localities", params={"name": "Villa Exemplo"}
                )
                assert [city["country_code"] for city in response.json()] == [
                    "US",
                    "BR",
                    "ES",
                ]
                for country, address, label in (
                    ("BR", "R. do Carmo", "Rua do Carmo"),
                    ("US", "123 Main Street", "123 Main St."),
                    ("ES", "calle Mayor", "C/ Mayor"),
                ):
                    places = client.get(
                        "/api/places", params={"q": f"{address}, Villa Exemplo"}
                    ).json()
                    matches = [
                        (place["country_code"], place["location_label"])
                        for place in places
                    ]
                    assert matches == [(country, label)]
                    city_id = places[0]["id"]
                    occurrences = client.get(
                        f"/api/localities/{city_id}/occurrences",
                        params={"year": 2026, "place": address},
                    )
                    assert occurrences.json()["total"] == 1

                places = client.get(
                    "/api/places",
                    params={"q": "R. do Carmo, Villa Exemplo", "country": "US"},
                )
                assert places.json() == []
                disabled = client.get(
                    "/api/localities", params={"name": "Villa Exemplo", "country": "PT"}
                )
                assert disabled.status_code == 422
    finally:
        engine.dispose()
