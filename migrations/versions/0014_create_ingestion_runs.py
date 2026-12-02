"""Record import execution and provenance."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ingestion_runs",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("connector", sa.Text(), nullable=False),
        sa.Column("region", sa.Text(), nullable=False),
        sa.Column("municipality_code", sa.String(7), nullable=True),
        sa.Column("model", sa.Text(), nullable=True),
        sa.Column("source_fingerprint", sa.String(64), nullable=True),
        sa.Column("status", sa.Text(), nullable=False, server_default="running"),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("counts", JSONB(), nullable=True),
        sa.Column("failure_type", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "(status = 'running' AND finished_at IS NULL AND counts IS NULL AND failure_type IS NULL)"
            " OR (status = 'succeeded' AND finished_at IS NOT NULL AND counts IS NOT NULL AND failure_type IS NULL)"
            " OR (status = 'failed' AND finished_at IS NOT NULL AND counts IS NULL AND failure_type IS NOT NULL)",
            name="ck_ingestion_runs_result",
        ),
    )


def downgrade() -> None:
    op.drop_table("ingestion_runs")
