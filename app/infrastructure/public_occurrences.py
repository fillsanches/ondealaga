from datetime import date, datetime

from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping

from app.domain.occurrence_period import OccurrencePeriod

PERIOD_FILTER = """
    o.occurred_year BETWEEN :year AND :end_year
    AND (
        o.occurred_year > :year
        OR CAST(:month AS smallint) IS NULL
        OR o.occurred_month >= :month
    )
    AND (
        o.occurred_year < :end_year
        OR CAST(:end_month AS smallint) IS NULL
        OR o.occurred_month <= :end_month
    )
"""


def summarize_public_occurrences(
    connection: Connection,
    country: str,
    subdivision: str | None,
    period: OccurrencePeriod,
) -> list[RowMapping]:
    return list(
        connection.execute(
            text(
                f"""
                SELECT l.subdivision_code,
                       CASE WHEN :by_locality THEN l.id END AS locality_id,
                       CASE WHEN :by_locality THEN l.name END AS locality_name,
                       count(*) AS total
                FROM occurrences o JOIN localities l ON l.id = o.locality_id
                WHERE l.country_code = :country
                  AND (CAST(:subdivision AS text) IS NULL OR
                       l.subdivision_code = :subdivision)
                  AND {PERIOD_FILTER}
                GROUP BY 1, 2, 3
                ORDER BY total DESC, l.subdivision_code, locality_name, locality_id
                """
            ),
            {
                "country": country,
                "subdivision": subdivision,
                "by_locality": subdivision is not None,
                "year": period.starts_on.year,
                "month": period.first_month,
                "end_year": period.ends_on.year,
                "end_month": period.last_month,
            },
        ).mappings()
    )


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


def search_places(
    connection: Connection, address_parts: list[str], city: str
) -> list[RowMapping]:
    return list(
        connection.execute(
            text(
                """
                SELECT DISTINCT l.id, l.name, l.country_code, l.subdivision_code,
                       o.location_label
                FROM occurrences o JOIN localities l ON l.id = o.locality_id
                WHERE o.location_label IS NOT NULL
                  AND char_length(o.location_label) <= 500
                  AND strpos(lower(l.name), lower(:city)) > 0
                  AND NOT EXISTS (
                      SELECT 1 FROM unnest(CAST(:parts AS text[])) AS part(value)
                      WHERE strpos(lower(o.location_label), lower(part.value)) = 0
                  )
                ORDER BY l.name, o.location_label, l.id
                LIMIT 20
                """
            ),
            {"parts": address_parts, "city": city},
        ).mappings()
    )


def list_public_occurrences(
    connection: Connection,
    locality_id: int,
    year: int,
    month: int | None,
    *,
    end_year: int,
    end_month: int | None,
    after_id: int,
    limit: int,
    place: str = "",
) -> tuple[int, datetime | None, list[RowMapping]]:
    filters = {
        "id": locality_id,
        "year": year,
        "month": month,
        "end_year": end_year,
        "end_month": end_month,
        "place": place,
    }
    predicate = """
        o.locality_id = :id
        AND (:place = '' OR strpos(lower(o.location_label), lower(:place)) > 0)
    """
    predicate = f"{predicate} AND {PERIOD_FILTER}"
    total, latest_published_at = connection.execute(
        text(
            f"SELECT count(*), max(o.published_at) FROM occurrences o WHERE {predicate}"
        ),
        filters,
    ).one()
    rows = connection.execute(
        text(
            f"""
            SELECT o.id, o.event_type, o.origin, o.occurred_year, o.occurred_month,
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
            WHERE {predicate} AND o.id > :after_id
            ORDER BY o.id
            LIMIT :limit
            """
        ),
        {**filters, "after_id": after_id, "limit": limit},
    ).mappings()
    return total, latest_published_at, list(rows)
