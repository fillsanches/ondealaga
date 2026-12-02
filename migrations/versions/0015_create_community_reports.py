"""Store private community submissions and their retry keys."""

import sqlalchemy as sa
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "community_reports",
        sa.Column(
            "proposal_id",
            sa.BigInteger(),
            sa.ForeignKey("occurrence_proposals.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "account_id",
            sa.BigInteger(),
            sa.ForeignKey("accounts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("request_id", sa.Uuid(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("scope", sa.String(16), nullable=False),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "scope IN ('municipality', 'address', 'street_segment', 'street_unknown', 'whole_street')",
            name="ck_community_report_scope",
        ),
        sa.UniqueConstraint(
            "account_id", "request_id", name="uq_community_report_request"
        ),
    )
    op.create_index(
        "ix_community_reports_account_date",
        "community_reports",
        ["account_id", "submitted_at"],
    )


def downgrade() -> None:
    op.drop_table("community_reports")
