"""Derive public search keys without changing the original place names."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        sa.DDL(
            r"""
            CREATE FUNCTION location_search_key(value text) RETURNS text
            LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
            RETURN btrim(regexp_replace(
                regexp_replace(lower(normalize(value, NFD)), U&'[\0300-\036f]', '', 'g'),
                '[^[:alnum:]]+', ' ', 'g'
            ))
            """
        )
    )
    op.execute(
        r"""
        CREATE FUNCTION address_search_key(search_key text, country_code text)
        RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
        RETURN CASE WHEN country_code = 'BR' THEN
            regexp_replace(regexp_replace(search_key, '\mav\M', 'avenida', 'g'),
                           '\mr\M', 'rua', 'g')
            ELSE search_key
        END
        """
    )
    op.execute(
        """
        CREATE FUNCTION address_search_matches(search_key text, term text)
        RETURNS boolean LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
        RETURN CASE
            WHEN term = '' THEN false
            WHEN term ~ '[0-9]' THEN search_key ~ ('(^| )' || term || '( |$)')
            ELSE strpos(search_key, term) > 0
        END
        """
    )
    op.add_column(
        "localities",
        sa.Column(
            "name_search_key",
            sa.Text(),
            sa.Computed("location_search_key(name)", persisted=True),
        ),
    )
    op.add_column(
        "occurrences",
        sa.Column(
            "label_search_key",
            sa.Text(),
            sa.Computed("location_search_key(location_label)", persisted=True),
        ),
    )


def downgrade() -> None:
    op.drop_column("occurrences", "label_search_key")
    op.drop_column("localities", "name_search_key")
    op.execute("DROP FUNCTION address_search_matches(text, text)")
    op.execute("DROP FUNCTION address_search_key(text, text)")
    op.execute("DROP FUNCTION location_search_key(text)")
