from contextlib import nullcontext
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import editorial
from app.infrastructure.accounts import SessionAccount

ORIGIN = "https://ondealaga.example"


def test_editorial_routes_require_session_role_and_same_origin(monkeypatch) -> None:
    app = FastAPI()
    app.include_router(editorial.router)
    app.state.auth_settings = SimpleNamespace(origin=ORIGIN)
    identity = None
    monkeypatch.setattr(editorial, "session_account", lambda _: identity)
    url = "/api/editorial/proposals"
    decision = {"outcome": "approve", "reason": " Source verified. "}
    with TestClient(app, base_url=ORIGIN) as client:
        run = {"connector": "atlas", "region": "sudeste", "municipality": "3302700"}
        runs = "/api/editorial/runs"
        assert client.post(runs, json=run).status_code == 401
        assert client.get(url).status_code == 401
        assert client.get(f"{url}/1").status_code == 401
        assert client.post(f"{url}/1/decision", json=decision).status_code == 401
        identity = SessionAccount(7, False)
        assert client.get(url).status_code == 403
        assert client.post(f"{url}/1/decision", json=decision).status_code == 403
        assert (
            client.post(runs, json=run, headers={"Origin": ORIGIN}).status_code == 403
        )
        identity = SessionAccount(7, True)
        assert client.post(runs, json=run).status_code == 403
        assert (
            client.post(
                runs, json=run | {"municipality": "4302700"}, headers={"Origin": ORIGIN}
            ).status_code
            == 422
        )
        assert client.post(f"{url}/1/decision", json=decision).status_code == 403
        assert (
            client.post(
                f"{url}/1/decision",
                json=decision,
                headers={"Origin": "https://elsewhere.example"},
            ).status_code
            == 403
        )

        connection = object()
        engine = SimpleNamespace(
            connect=lambda: nullcontext(connection),
            begin=lambda: nullcontext(connection),
        )
        monkeypatch.setattr(editorial, "account_engine", lambda: engine)
        monkeypatch.setattr(
            editorial,
            "list_pending_proposals",
            lambda _, after_id: [{"id": after_id + 1}],
        )
        monkeypatch.setattr(
            editorial,
            "get_proposal",
            lambda _, proposal_id: {"id": 1} if proposal_id == 1 else None,
        )

        def record(store, proposal_id, outcome, *, reviewer, reason):
            assert store.connection is connection
            assert (proposal_id, outcome, reviewer, reason) == (
                1,
                "approve",
                "account:7",
                "Source verified.",
            )
            return 12

        monkeypatch.setattr(editorial, "decide_proposal", record)

        def enqueue(conn, connector, region, municipality):
            assert conn is connection
            assert (connector, region, municipality) == ("atlas", "sudeste", "3302700")
            return 30

        monkeypatch.setattr(editorial, "enqueue_run", enqueue)
        queued = client.post(runs, json=run, headers={"Origin": ORIGIN})
        assert queued.status_code == 202
        assert queued.json() == {"run_id": 30}
        response = client.get(url, params={"after_id": 20})
        assert response.headers["cache-control"] == "no-store"
        assert response.json() == [{"id": 21}]
        assert client.get(f"{url}/1").json() == {"id": 1}
        assert client.get(f"{url}/2").status_code == 404
        response = client.post(
            f"{url}/1/decision",
            json=decision | {"reviewer": "spoofed"},
            headers={"Origin": ORIGIN},
        )
        assert response.json() == {"occurrence_id": 12}
