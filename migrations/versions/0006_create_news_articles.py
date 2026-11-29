"""Store published news and its source metadata."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "news_articles",
        sa.Column("slug", sa.Text(), primary_key=True),
        sa.Column("original_url", sa.Text(), nullable=False, unique=True),
        sa.Column("published_on", sa.Date(), nullable=False),
        sa.Column("country_code", sa.String(2), nullable=False),
        sa.Column("subdivision_code", sa.String(32)),
        sa.Column("city", sa.String(160)),
        sa.Column("article", JSONB(), nullable=False),
    )
    op.create_index(
        "ix_news_articles_scope",
        "news_articles",
        ["country_code", "subdivision_code", "city", "published_on"],
    )


def downgrade() -> None:
    op.drop_table("news_articles")
