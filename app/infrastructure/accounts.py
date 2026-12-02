from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from hashlib import sha256
from secrets import token_urlsafe

from sqlalchemy import Engine, create_engine, text

from app.infrastructure.database import database_url


@dataclass(frozen=True)
class SessionAccount:
    id: int
    can_review: bool


@lru_cache(maxsize=1)
def account_engine() -> Engine:
    return create_engine(database_url(), pool_pre_ping=True)


def _digest(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def create_session(subject: str, previous_token: str | None, lifetime: int) -> str:
    token = token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(seconds=lifetime)
    with account_engine().begin() as connection:
        account_id = connection.execute(
            text(
                """
                INSERT INTO accounts (google_subject) VALUES (:subject)
                ON CONFLICT (google_subject) DO NOTHING
                RETURNING id
                """
            ),
            {"subject": subject},
        ).scalar_one_or_none()
        if account_id is None:
            account_id = connection.execute(
                text("SELECT id FROM accounts WHERE google_subject = :subject"),
                {"subject": subject},
            ).scalar_one()
        connection.execute(
            text("DELETE FROM account_sessions WHERE expires_at <= now()")
        )
        if previous_token:
            connection.execute(
                text("DELETE FROM account_sessions WHERE token_digest = :digest"),
                {"digest": _digest(previous_token)},
            )
        connection.execute(
            text(
                """
                INSERT INTO account_sessions (token_digest, account_id, expires_at)
                VALUES (:digest, :account_id, :expires_at)
                """
            ),
            {
                "digest": _digest(token),
                "account_id": account_id,
                "expires_at": expires_at,
            },
        )
    return token


def find_session_account(token: str) -> SessionAccount | None:
    with account_engine().connect() as connection:
        row = connection.execute(
            text("""
                SELECT accounts.id, accounts.can_review
                FROM account_sessions
                JOIN accounts ON accounts.id = account_sessions.account_id
                WHERE token_digest = :digest AND expires_at > now()
            """),
            {"digest": _digest(token)},
        ).one_or_none()
        return SessionAccount(row.id, row.can_review) if row else None


def revoke_session(token: str) -> None:
    with account_engine().begin() as connection:
        connection.execute(
            text("DELETE FROM account_sessions WHERE token_digest = :digest"),
            {"digest": _digest(token)},
        )
