import io
import json
import os
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app import public_occurrences
from app.application.editorial_review import decide_proposal
from app.domain.editorial_review import ReviewOutcome
from app.infrastructure import gemini_floods
from app.infrastructure.brazil_data import Municipality, read_atlas, read_municipalities
from app.infrastructure.database import database_url
from app.infrastructure.editorial_review import PostgresReviewStore
from app.infrastructure.proposals import get_proposal
from app.infrastructure.regional_import import import_events, import_municipalities
from app.main import app

CATALOG = b'[{"id":3302700, "nome":"Maric\\u00e1"}]'
ATLAS = (
    "Protocolo_S2iD;Cod_IBGE_Mun;Sigla_UF;Cod_Cobrade;Data_Evento;Nome_Municipio\n"
    "RJ-example;3302700;RJ;12300;05/04/2015;Maricá\n"
    "RS-example;4314902;RS;12200;05/04/2015;Porto Alegre\n"
    "RJ-invalid;3302700;RJ;12100;31/02/2015;Maricá\n"
).encode("cp1252")


def test_region_filters_records_and_preserves_official_identity() -> None:
    assert read_municipalities("sudeste", CATALOG) == [
        Municipality("3302700", "Maricá", "RJ")
    ]
    with pytest.raises(ValueError, match="fora da região"):
        read_municipalities("sul", CATALOG)
    events, skipped = read_atlas(ATLAS, "sudeste")
    assert skipped == 1
    assert len(events) == 1
    assert events[0].key == "atlas:RJ-example:3302700"
    assert events[0].event_type == "flood"
    assert events[0].date_parts == (2015, 4, 5)


def test_gemini_requires_a_literal_excerpt(monkeypatch: pytest.MonkeyPatch) -> None:
    document = "Em 2015, houve alagamento em Maricá."
    answer = {
        "event_type": "flood",
        "year": 2015,
        "month": None,
        "day": None,
        "location": None,
        "excerpt": document,
    }

    def respond(request, timeout):
        assert request.host == "generativelanguage.googleapis.com"
        assert timeout == 60
        response = {
            "candidates": [
                {
                    "finishReason": "STOP",
                    "content": {"parts": [{"text": json.dumps([answer])}]},
                }
            ]
        }
        return io.BytesIO(json.dumps(response).encode())

    monkeypatch.setattr(gemini_floods, "open_gemini", respond)
    municipality = Municipality("3302700", "Maricá", "RJ")
    args = (
        document,
        municipality,
        "Public source",
        "https://example.org/article",
        "test",
    )
    assert gemini_floods.extract_events(*args)[0].date_parts == (2015, None, None)
    answer["excerpt"] = "Invented excerpt."
    with pytest.raises(ValueError, match="texto original"):
        gemini_floods.extract_events(*args)


def test_gemini_rejects_oversized_response(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(gemini_floods, "MAX_RESPONSE_BYTES", 64)
    monkeypatch.setattr(
        gemini_floods, "open_gemini", lambda *args, **kwargs: io.BytesIO(b"x" * 65)
    )
    with pytest.raises(ValueError, match="excede o tamanho"):
        gemini_floods.extract_events(
            "Public flood report.",
            Municipality("3302700", "Marica", "RJ"),
            "Public source",
            "https://example.org/source",
            "test",
        )


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_import_is_repeatable_and_municipality_is_searchable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            municipalities = read_municipalities("sudeste", CATALOG)
            events, _ = read_atlas(ATLAS, "sudeste")
            import_municipalities(connection, municipalities)
            import_municipalities(connection, municipalities)
            created, repeated, missing = import_events(connection, events)
            assert (len(created), repeated, missing) == (1, 0, 0)
            assert import_events(connection, events) == ([], 1, 0)
            assert (
                "RJ-example" in get_proposal(connection, created[0])["import_evidence"]
            )

            adapter = SimpleNamespace(connect=lambda: nullcontext(connection))
            monkeypatch.setattr(public_occurrences, "public_engine", lambda: adapter)
            with TestClient(app) as client:
                response = client.get("/api/places", params={"q": "Marica"})
                assert response.status_code == 200
                cities = response.json()
                assert len(cities) == 1
                assert cities[0]["name"] == "Maricá"
                endpoint = f"/api/localities/{cities[0]['id']}/occurrences"
                assert client.get(endpoint, params={"year": 2015}).json()["total"] == 0
                decide_proposal(
                    PostgresReviewStore(connection),
                    created[0],
                    ReviewOutcome.APPROVE,
                    reviewer="Test reviewer",
                    reason="Verified against the source.",
                )
                published = client.get(endpoint, params={"year": 2015}).json()
                assert published["total"] == 1
                assert published["items"][0]["geometry"] is None
    finally:
        engine.dispose()
