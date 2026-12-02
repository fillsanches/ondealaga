"""Allow operators to queue fixed-source imports for a worker."""

import sqlalchemy as sa
from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None

FINISHED = (
    "(status = 'succeeded' AND finished_at IS NOT NULL AND counts IS NOT NULL AND failure_type IS NULL)"
    " OR (status = 'failed' AND finished_at IS NOT NULL AND counts IS NULL AND failure_type IS NOT NULL)"
)


def set_constraint(active_status: str) -> None:
    op.drop_constraint("ck_ingestion_runs_result", "ingestion_runs")
    op.create_check_constraint(
        "ck_ingestion_runs_result",
        "ingestion_runs",
        f"({active_status} AND finished_at IS NULL AND counts IS NULL AND failure_type IS NULL) OR {FINISHED}",
    )


def upgrade() -> None:
    set_constraint("status IN ('queued', 'running')")
    op.create_index(
        "ix_ingestion_runs_queued",
        "ingestion_runs",
        ["id"],
        postgresql_where=sa.text("status = 'queued'"),
    )


def downgrade() -> None:
    op.drop_index("ix_ingestion_runs_queued", table_name="ingestion_runs")
    op.execute(
        "UPDATE ingestion_runs SET status = 'failed', finished_at = now(), "
        "failure_type = 'SchemaDowngrade' WHERE status = 'queued'"
    )
    set_constraint("status = 'running'")
