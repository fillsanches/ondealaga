"""Keep occurrence publication time separate from the event date."""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "occurrences", sa.Column("published_at", sa.DateTime(timezone=True))
    )
    op.execute(
        """
        UPDATE occurrences o
        SET published_at = publication.decided_at
        FROM (
            SELECT occurrence_id, min(decided_at) AS decided_at
            FROM editorial_decisions
            WHERE outcome = 'approved'
            GROUP BY occurrence_id
        ) publication
        WHERE o.id = publication.occurrence_id
        """
    )
    op.alter_column("occurrences", "published_at", server_default=sa.func.now())


def downgrade() -> None:
    op.drop_column("occurrences", "published_at")
