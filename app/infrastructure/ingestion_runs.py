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
