"""Track source identities and excerpts for imported proposals."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "imported_occurrence_proposals",
        sa.Column("import_key", sa.Text(), primary_key=True),
        sa.Column(
            "proposal_id",
            sa.BigInteger(),
            sa.ForeignKey("occurrence_proposals.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("evidence_text", sa.Text(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("imported_occurrence_proposals")
