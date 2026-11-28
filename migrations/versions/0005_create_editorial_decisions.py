"""Record editorial decisions and the occurrences they publish."""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "editorial_decisions",
        sa.Column("proposal_id", sa.BigInteger(), primary_key=True),
        sa.Column("occurrence_id", sa.BigInteger()),
        sa.Column("outcome", sa.Text(), nullable=False),
        sa.Column("reviewer", sa.Text(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "decided_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["proposal_id"], ["occurrence_proposals.id"], name="fk_decisions_proposal"
        ),
        sa.ForeignKeyConstraint(
            ["occurrence_id"], ["occurrences.id"], name="fk_decisions_occurrence"
        ),
        sa.CheckConstraint(
            "(outcome = 'approved' AND occurrence_id IS NOT NULL) OR "
            "(outcome = 'rejected' AND occurrence_id IS NULL)",
            name="ck_decisions_outcome_occurrence",
        ),
        sa.CheckConstraint("reviewer ~ '[^[:space:]]'", name="ck_decisions_reviewer"),
        sa.CheckConstraint("reason ~ '[^[:space:]]'", name="ck_decisions_reason"),
    )


def downgrade() -> None:
    op.drop_table("editorial_decisions")
