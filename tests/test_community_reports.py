import os
from contextlib import nullcontext
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app import community_reports
from app.infrastructure.accounts import SessionAccount
from app.infrastructure.database import database_url
from app.infrastructure.proposals import get_proposal

ORIGIN = "https://ondealaga.example"
REPORTS = "/api/community/reports"
PAYLOAD = {
    "locality_id": 1,
    "event_type": "flood",
    "year": 2024,
    "month": 2,
    "day": 29,
    "scope": "municipality",
    "description": "Water covered the main access road.",
}


def test_report_requires_authentication_valid_origin_and_consistent_data(
    monkeypatch,
) -> None:
    app = FastAPI()
    app.include_router(community_reports.router)
    app.state.auth_settings = SimpleNamespace(origin=ORIGIN)
    payload = PAYLOAD | {"request_id": str(uuid4())}
    with TestClient(app, base_url=ORIGIN) as client:
        monkeypatch.setattr(community_reports, "session_account", lambda _: None)
        assert client.post(REPORTS, json=payload).status_code == 401
        monkeypatch.setattr(
            community_reports, "session_account", lambda _: SessionAccount(7, False)
        )
        assert client.post(REPORTS, json=payload).status_code == 403
        headers = {"Origin": ORIGIN}
        for invalid in (
            {"scope": "whole_street"},
            {"location": "A street"},
            {"year": 2023},
            {"evidence_url": "https://username:secret@example.org"},
            {"event_type": "fire"},
        ):
            assert (
                client.post(
                    REPORTS, json=payload | invalid, headers=headers
                ).status_code
                == 422
            )


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_community_reports_are_private_idempotent_and_limited(monkeypatch) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            account_id = connection.execute(
                text(
                    "INSERT INTO accounts (google_subject) VALUES (:subject) RETURNING id"
                ),
                {"subject": str(uuid4())},
            ).scalar_one()
            locality_id = connection.execute(
                text(
                    "INSERT INTO localities (name, country_code) VALUES ('Community test', 'BR') RETURNING id"
                )
            ).scalar_one()
            app = FastAPI()
            app.include_router(community_reports.router)
            app.state.auth_settings = SimpleNamespace(origin=ORIGIN)
            monkeypatch.setattr(
                community_reports,
                "session_account",
                lambda _: SessionAccount(account_id, False),
            )
            monkeypatch.setattr(
                community_reports,
                "account_engine",
                lambda: SimpleNamespace(begin=lambda: nullcontext(connection)),
            )
            with TestClient(app, base_url=ORIGIN) as client:
                payload = PAYLOAD | {
                    "locality_id": locality_id,
                    "request_id": str(uuid4()),
                }
                headers = {"Origin": ORIGIN}
                response = client.post(REPORTS, json=payload, headers=headers)
                assert response.status_code == 201
                assert response.headers["cache-control"] == "no-store"
                proposal_id = response.json()["proposal_id"]
                proposal = get_proposal(connection, proposal_id)
                assert proposal["status"] == "pending"
                assert proposal["community_description"] == PAYLOAD["description"]
                assert proposal["community_scope"] == "municipality"
                assert (
                    connection.execute(
                        text(
                            "SELECT count(*) FROM occurrences WHERE locality_id = :id"
                        ),
                        {"id": locality_id},
                    ).scalar_one()
                    == 0
                )
                for _ in range(9):
                    retry = payload | {
                        "request_id": str(uuid4()),
                        "evidence_url": "https://example.org/flood",
                    }
                    assert (
                        client.post(REPORTS, json=retry, headers=headers).status_code
                        == 201
                    )
                assert (
                    client.post(
                        REPORTS,
                        json=payload | {"request_id": str(uuid4())},
                        headers=headers,
                    ).status_code
                    == 429
                )
                assert client.post(REPORTS, json=payload, headers=headers).json() == {
                    "proposal_id": proposal_id
                }
    finally:
        engine.dispose()
