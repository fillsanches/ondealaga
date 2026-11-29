"""Record how published flood occurrences entered the system."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("occurrence_proposals", "occurrences"):
        op.add_column(
            table,
            sa.Column("origin", sa.Text(), nullable=False, server_default="system"),
        )
        op.create_check_constraint(
            f"ck_{table}_origin", table, "origin IN ('system', 'community')"
        )


def downgrade() -> None:
    for table in ("occurrences", "occurrence_proposals"):
        op.drop_constraint(f"ck_{table}_origin", table, type_="check")
        op.drop_column(table, "origin")
