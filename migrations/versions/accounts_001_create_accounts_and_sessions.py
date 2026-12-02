"""Create provider-backed accounts and revocable web sessions."""

from alembic import op

revision = "accounts_001"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE accounts (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            google_subject varchar(255) NOT NULL UNIQUE,
            created_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute("""
        CREATE TABLE account_sessions (
            token_digest varchar(64) PRIMARY KEY,
            account_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
            expires_at timestamptz NOT NULL
        )
    """)
    op.execute(
        "CREATE INDEX account_sessions_expiry_idx ON account_sessions (expires_at)"
    )
    op.execute(
        "CREATE INDEX account_sessions_account_idx ON account_sessions (account_id)"
    )


def downgrade() -> None:
    op.drop_table("account_sessions")
    op.drop_table("accounts")
