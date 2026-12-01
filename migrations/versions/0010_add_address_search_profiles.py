"""Expand searchable address aliases with a profile supplied by the API."""

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE FUNCTION address_search_key(search_key text, profile jsonb) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE
        RETURN CASE WHEN search_key IS NULL OR profile IS NULL THEN search_key ELSE (
            SELECT coalesce(string_agg(
                coalesce(
                    CASE WHEN ordinal > 1 AND ordinal = array_length(tokens, 1)
                         THEN profile -> 'suffixes' ->> token END,
                    profile -> 'tokens' ->> token,
                    token
                ), ' ' ORDER BY ordinal
            ), '')
            FROM (SELECT string_to_array(search_key, ' ') AS tokens) address
            CROSS JOIN LATERAL unnest(tokens) WITH ORDINALITY AS words(token, ordinal)
        ) END
        """
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION address_search_key(text, jsonb)")
