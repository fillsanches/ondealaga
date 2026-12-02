import os
from types import SimpleNamespace
from unittest.mock import AsyncMock
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import auth
from app.infrastructure.accounts import (
    SessionAccount,
    account_engine,
    create_session,
    find_session_account,
    revoke_session,
)

ORIGIN = "https://ondealaga.example"
AUTH_ENV = {
    "AUTH_PUBLIC_ORIGIN": ORIGIN,
    "AUTH_GOOGLE_CLIENT_ID": "test-client",
    "AUTH_GOOGLE_CLIENT_SECRET": "test-google-secret",
    "AUTH_STATE_SECRET": "test-state-secret-that-is-long-enough",
}


@pytest.fixture
def auth_app(monkeypatch: pytest.MonkeyPatch) -> FastAPI:
    for key, value in AUTH_ENV.items():
        monkeypatch.setenv(key, value)
    app = FastAPI()
    app.include_router(auth.router)
    auth.configure_auth(app)
    return app


def test_public_deployment_without_oauth(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in AUTH_ENV:
        monkeypatch.delenv(key, raising=False)
    app = FastAPI()
    app.include_router(auth.router)
    auth.configure_auth(app)
    with TestClient(app, base_url=ORIGIN) as client:
        status = client.get("/api/auth/session")
        assert status.json() == {"enabled": False, "authenticated": False}
        assert status.headers["cache-control"] == "no-store"
        response = client.get("/api/auth/google", follow_redirects=False)
        assert response.headers["location"] == "/entrar?erro=indisponivel"


def test_auth_settings_refuse_insecure_public_origin(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for key, value in AUTH_ENV.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setenv("AUTH_PUBLIC_ORIGIN", "http://public.example")
    with pytest.raises(ValueError, match="Invalid AUTH"):
        auth.AuthSettings.from_environment()


def test_google_flow_sets_state_nonce_and_pkce(
    auth_app: FastAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    for proxy in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
        monkeypatch.delenv(proxy, raising=False)
        monkeypatch.delenv(proxy.lower(), raising=False)
    auth_app.state.google.server_metadata = {
        "authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth",
        "_loaded_at": 1,
    }
    with TestClient(auth_app, base_url=ORIGIN) as client:
        response = client.get("/api/auth/google", follow_redirects=False)
        location = urlsplit(response.headers["location"])
        params = parse_qs(location.query)
        assert location.hostname == "accounts.google.com"
        assert params["redirect_uri"] == [ORIGIN + auth.CALLBACK_PATH]
        assert params["scope"] == ["openid"]
        assert params["code_challenge_method"] == ["S256"]
        assert {"state", "nonce", "code_challenge"} <= params.keys()
        cookie = response.headers["set-cookie"].lower()
        assert all(flag in cookie for flag in ("httponly", "secure", "samesite=lax"))
        assert f"path={auth.CALLBACK_PATH}" in cookie
        invalid = client.get(
            auth.CALLBACK_PATH,
            params={"code": "invalid", "state": "wrong"},
            follow_redirects=False,
        )
        assert invalid.headers["location"] == "/entrar?erro=login"
        assert auth_app.state.auth_settings.cookie not in client.cookies


def test_session_cookie_and_origin_checked_logout(
    auth_app: FastAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    provider = AsyncMock(
        return_value={"id_token": "validated", "userinfo": {"sub": "google-1"}}
    )
    auth_app.state.google = SimpleNamespace(authorize_access_token=provider)
    calls = []

    def create(subject: str, previous: str | None, seconds: int) -> str:
        calls.append((subject, previous, seconds))
        return "session-token"

    monkeypatch.setattr(auth, "create_session", create)
    monkeypatch.setattr(
        auth,
        "find_session_account",
        lambda token: SessionAccount(1, False) if token == "session-token" else None,
    )
    revoked = []
    monkeypatch.setattr(auth, "revoke_session", revoked.append)
    with TestClient(auth_app, base_url=ORIGIN) as client:
        response = client.get(auth.CALLBACK_PATH, follow_redirects=False)
        assert response.headers["location"] == "/entrar"
        cookie = response.headers["set-cookie"].lower()
        assert cookie.startswith("__host-onde_alaga_session=")
        assert all(
            flag in cookie for flag in ("httponly", "secure", "samesite=lax", "path=/")
        )
        assert client.get("/api/auth/session").json()["authenticated"] is True
        client.get(auth.CALLBACK_PATH, follow_redirects=False)
        assert calls == [
            ("google-1", None, 28800),
            ("google-1", "session-token", 28800),
        ]
        assert (
            client.post(
                "/api/auth/logout", headers={"Origin": "https://other.example"}
            ).status_code
            == 403
        )
        assert client.post("/api/auth/logout").status_code == 403
        assert revoked == []
        assert (
            client.post("/api/auth/logout", headers={"Origin": ORIGIN}).status_code
            == 204
        )
        assert revoked == ["session-token"]
        assert client.get("/api/auth/session").json()["authenticated"] is False


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_database_reuses_account_and_revokes_or_expires_sessions() -> None:
    subject = str(uuid4())
    try:
        first = create_session(subject, None, 60)
        assert find_session_account(first)
        second = create_session(subject, first, 60)
        assert first != second
        assert not find_session_account(first)
        assert find_session_account(second)
        revoke_session(second)
        assert not find_session_account(second)
        assert not find_session_account(create_session(subject, None, -1))
    finally:
        with account_engine().begin() as connection:
            connection.execute(
                text("DELETE FROM accounts WHERE google_subject = :subject"),
                {"subject": subject},
            )
