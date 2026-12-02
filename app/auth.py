import os
from dataclasses import dataclass
from urllib.parse import urlsplit

from authlib.integrations.base_client import OAuthError
from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from httpx2 import HTTPError
from joserfc.errors import JoseError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.sessions import SessionMiddleware

from app.infrastructure.accounts import (
    SessionAccount,
    create_session,
    find_session_account,
    revoke_session,
)

SESSION_SECONDS = 8 * 60 * 60
CALLBACK_PATH = "/api/auth/google/callback"
router = APIRouter(prefix="/api/auth", tags=["authentication"])


@dataclass(frozen=True)
class AuthSettings:
    origin: str
    client_id: str
    client_secret: str
    state_secret: str

    @property
    def secure(self) -> bool:
        return self.origin.startswith("https://")

    @property
    def cookie(self) -> str:
        return "__Host-onde_alaga_session" if self.secure else "onde_alaga_session"

    @classmethod
    def from_environment(cls) -> "AuthSettings | None":
        client_id = os.getenv("AUTH_GOOGLE_CLIENT_ID", "")
        client_secret = os.getenv("AUTH_GOOGLE_CLIENT_SECRET", "")
        state_secret = os.getenv("AUTH_STATE_SECRET", "")
        origin = os.getenv("AUTH_PUBLIC_ORIGIN", "").rstrip("/")
        if not any((client_id, client_secret, state_secret, origin)):
            return None

        url = urlsplit(origin)
        local_http = url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"}
        if (
            not client_id
            or not client_secret
            or len(state_secret) < 32
            or not (url.scheme == "https" or local_http)
            or not url.hostname
            or url.username is not None
            or url.path
            or url.query
            or url.fragment
        ):
            raise ValueError("Invalid AUTH configuration. See docs/authentication.md.")
        return cls(origin, client_id, client_secret, state_secret)


def configure_auth(app: FastAPI) -> None:
    settings = AuthSettings.from_environment()
    app.state.auth_settings = settings
    if settings is None:
        return

    oauth = OAuth()
    app.state.google = oauth.register(
        name="google",
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_id=settings.client_id,
        client_secret=settings.client_secret,
        client_kwargs={
            "scope": "openid",
            "code_challenge_method": "S256",
            "timeout": 10,
        },
    )
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.state_secret,
        session_cookie="onde_alaga_oauth",
        max_age=600,
        path=CALLBACK_PATH,
        same_site="lax",
        https_only=settings.secure,
    )


def _redirect(path: str) -> RedirectResponse:
    return RedirectResponse(
        path,
        status_code=303,
        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"},
    )


def session_account(request: Request) -> SessionAccount | None:
    settings = request.app.state.auth_settings
    token = request.cookies.get(settings.cookie) if settings else None
    return find_session_account(token) if token else None


@router.get("/session")
def session_status(request: Request) -> JSONResponse:
    account = session_account(request)
    status = {
        "enabled": request.app.state.auth_settings is not None,
        "authenticated": account is not None,
    }
    if account:
        status.update(account_id=account.id, can_review=account.can_review)
    return JSONResponse(
        status,
        headers={"Cache-Control": "no-store"},
    )


@router.get("/google")
async def sign_in(request: Request) -> Response:
    settings = request.app.state.auth_settings
    if settings is None:
        return _redirect("/entrar?erro=indisponivel")
    try:
        response = await request.app.state.google.authorize_redirect(
            request, settings.origin + CALLBACK_PATH
        )
    except (OAuthError, HTTPError, ValueError):
        return _redirect("/entrar?erro=login")
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@router.get("/google/callback")
async def google_callback(request: Request) -> Response:
    settings = request.app.state.auth_settings
    if settings is None:
        return _redirect("/entrar?erro=indisponivel")

    try:
        token = await request.app.state.google.authorize_access_token(request)
    except (OAuthError, HTTPError, JoseError, ValueError):
        return _redirect("/entrar?erro=login")

    claims = token.get("userinfo")
    subject = claims.get("sub") if claims and token.get("id_token") else None
    if not isinstance(subject, str) or not 0 < len(subject) <= 255:
        return _redirect("/entrar?erro=login")

    session_token = await run_in_threadpool(
        create_session, subject, request.cookies.get(settings.cookie), SESSION_SECONDS
    )
    response = _redirect("/entrar")
    response.set_cookie(
        settings.cookie,
        session_token,
        max_age=SESSION_SECONDS,
        secure=settings.secure,
        httponly=True,
        samesite="lax",
    )
    return response


@router.post("/logout")
def logout(request: Request) -> Response:
    settings = request.app.state.auth_settings
    if settings is None:
        return Response(status_code=204, headers={"Cache-Control": "no-store"})
    if request.headers.get("origin") != settings.origin:
        raise HTTPException(status_code=403, detail="Origin not allowed")

    token = request.cookies.get(settings.cookie)
    if token:
        revoke_session(token)
    response = Response(status_code=204, headers={"Cache-Control": "no-store"})
    response.delete_cookie(
        settings.cookie, secure=settings.secure, httponly=True, samesite="lax"
    )
    return response
