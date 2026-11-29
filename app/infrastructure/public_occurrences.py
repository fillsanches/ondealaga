from datetime import date

from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping


def get_locality(connection: Connection, locality_id: int) -> RowMapping | None:
    return (
        connection.execute(
            text(
                "SELECT id, name, country_code, subdivision_code "
                "FROM localities WHERE id = :id"
            ),
            {"id": locality_id},
        )
        .mappings()
        .one_or_none()
    )


def search_localities(connection: Connection, name: str) -> list[RowMapping]:
    return list(
        connection.execute(
            text(
                """
                SELECT id, name, country_code, subdivision_code
                FROM localities
                WHERE strpos(lower(name), lower(:name)) > 0
                ORDER BY (lower(name) = lower(:name)) DESC, name, id
                LIMIT 20
                """
            ),
            {"name": name},
        ).mappings()
    )


def list_coverage_intervals(
    connection: Connection, locality_id: int, starts_on: date, ends_on: date
) -> list[tuple[date, date]]:
    rows = connection.execute(
        text(
            """
            SELECT starts_on, ends_on FROM source_coverages
            WHERE locality_id = :id AND starts_on <= :ends_on AND ends_on >= :starts_on
            """
        ),
        {"id": locality_id, "starts_on": starts_on, "ends_on": ends_on},
    )
    return [(row.starts_on, row.ends_on) for row in rows]


def list_public_occurrences(
    connection: Connection,
    locality_id: int,
    year: int,
    month: int | None,
    *,
    after_id: int,
    limit: int,
) -> tuple[int, list[RowMapping]]:
    filters = {
        "id": locality_id,
        "year": year,
        "month": month,
    }
    total = connection.execute(
        text(
            """
            SELECT count(*) FROM occurrences
            WHERE locality_id = :id AND occurred_year = :year
              AND (CAST(:month AS smallint) IS NULL OR occurred_month = :month)
            """
        ),
        filters,
    ).scalar_one()
    rows = connection.execute(
        text(
            """
            SELECT o.id, o.event_type, o.occurred_year, o.occurred_month,
                   o.occurred_day, o.location_label, o.location_precision,
                   CAST(ST_AsGeoJSON(o.location::geometry) AS json) AS geometry,
                   COALESCE((
                       SELECT json_agg(json_build_object(
                           'source', s.name, 'original_url', e.original_url,
                           'published_on', e.published_on
                       ) ORDER BY s.id, e.original_url)
                       FROM evidence e JOIN sources s ON s.id = e.source_id
                       WHERE e.occurrence_id = o.id
                   ), '[]'::json) AS evidence
            FROM occurrences o
            WHERE o.locality_id = :id AND o.occurred_year = :year
              AND o.id > :after_id
              AND (CAST(:month AS smallint) IS NULL OR o.occurred_month = :month)
            ORDER BY o.id
            LIMIT :limit
            """
        ),
        {**filters, "after_id": after_id, "limit": limit},
    ).mappings()
    return total, list(rows)
