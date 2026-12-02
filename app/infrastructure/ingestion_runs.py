import json

from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping


def start_run(
    connection: Connection,
    connector: str,
    region: str,
    municipality_code: str | None,
    model: str | None,
) -> int:
    return connection.execute(
        text("""
            INSERT INTO ingestion_runs (connector, region, municipality_code, model)
            VALUES (:connector, :region, :municipality_code, :model) RETURNING id
        """),
        {
            "connector": connector,
            "region": region,
            "municipality_code": municipality_code,
            "model": model,
        },
    ).scalar_one()


def finish_run(
    connection: Connection,
    run_id: int,
    fingerprint: str | None,
    *,
    counts: dict[str, int] | None = None,
    failure_type: str | None = None,
) -> None:
    connection.execute(
        text("""
            UPDATE ingestion_runs SET status = :status, finished_at = now(), counts = CAST(:counts AS jsonb),
                source_fingerprint = :fingerprint, failure_type = :failure_type
            WHERE id = :id AND status = 'running'
        """),
        {
            "id": run_id,
            "status": "failed" if failure_type else "succeeded",
            "counts": json.dumps(counts) if counts is not None else None,
            "fingerprint": fingerprint,
            "failure_type": failure_type,
        },
    )


def enqueue_run(
    connection: Connection, connector: str, region: str, municipality_code: str | None
) -> int:
    connection.execute(text("SELECT pg_advisory_xact_lock(724331, 4)"))
    values = {
        "connector": connector,
        "region": region,
        "municipality": municipality_code,
    }
    existing = connection.execute(
        text("""
            SELECT id FROM ingestion_runs
            WHERE connector = :connector AND region = :region
              AND municipality_code IS NOT DISTINCT FROM :municipality
              AND status = 'queued'
            ORDER BY id LIMIT 1
        """),
        values,
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    return connection.execute(
        text("""
            INSERT INTO ingestion_runs (connector, region, municipality_code, status)
            VALUES (:connector, :region, :municipality, 'queued') RETURNING id
        """),
        values,
    ).scalar_one()


def claim_run(connection: Connection) -> RowMapping | None:
    return (
        connection.execute(
            text("""
            UPDATE ingestion_runs SET status = 'running', started_at = now()
            WHERE id = (
                SELECT id FROM ingestion_runs WHERE status = 'queued'
                ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
            )
            RETURNING id, connector, region, municipality_code
        """),
        )
        .mappings()
        .one_or_none()
    )


def list_runs(connection: Connection) -> list[RowMapping]:
    return list(
        connection.execute(
            text("""
            SELECT id, connector, region, municipality_code, model, source_fingerprint,
                   status, started_at, finished_at, counts, failure_type
            FROM ingestion_runs
            ORDER BY id DESC LIMIT 50
        """),
        ).mappings()
    )
