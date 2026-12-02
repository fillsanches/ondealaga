import os

import pytest
from sqlalchemy import create_engine

from app.infrastructure.database import database_url
from app.infrastructure.ingestion_runs import finish_run, list_runs, start_run


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_run_history_keeps_outcomes_and_source_fingerprint() -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            atlas_id = start_run(connection, "atlas", "sudeste", "3302700", None)
            gemini_id = start_run(connection, "gemini", "sudeste", "3302700", "example")
            atlas, gemini = sorted(list_runs(connection)[:2], key=lambda run: run["id"])
            assert atlas["id"] == atlas_id and atlas["status"] == "running"
            assert gemini["id"] == gemini_id and gemini["model"] == "example"

            fingerprint = "f" * 64
            finish_run(connection, atlas_id, fingerprint, counts={"created": 2})
            finish_run(connection, gemini_id, None, failure_type="ValueError")
            finish_run(connection, atlas_id, None, failure_type="ValueError")

            failed, completed = list_runs(connection)[:2]
            assert (
                failed["status"] == "failed" and failed["failure_type"] == "ValueError"
            )
            assert completed["status"] == "succeeded"
            assert completed["counts"] == {"created": 2}
            assert completed["source_fingerprint"] == fingerprint
            assert completed["finished_at"] is not None
    finally:
        engine.dispose()
