import os
import sys
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine

from app import import_regional_data, ingestion_worker
from app.infrastructure.database import database_url
from app.infrastructure.ingestion_runs import (
    claim_run,
    enqueue_run,
    finish_run,
    list_runs,
    start_run,
)


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_run_history_keeps_outcomes_and_source_fingerprint() -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            queued = enqueue_run(connection, "atlas", "sudeste", "3302700")
            assert enqueue_run(connection, "atlas", "sudeste", "3302700") == queued
            assert list_runs(connection)[0]["status"] == "queued"
            claimed = claim_run(connection)
            assert claimed["id"] == queued
            assert claimed["municipality_code"] == "3302700"
            assert claim_run(connection) is None
            finish_run(connection, queued, None, failure_type="TestInterrupted")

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


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_worker_executes_one_fixed_source_job(monkeypatch) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            run_id = enqueue_run(connection, "ibge", "sudeste", None)
            adapter = SimpleNamespace(
                begin=lambda: nullcontext(connection), dispose=lambda: None
            )
            monkeypatch.setattr(
                ingestion_worker, "create_engine", lambda *args, **kwargs: adapter
            )
            monkeypatch.setattr(
                import_regional_data, "create_engine", lambda *args: adapter
            )
            monkeypatch.setattr(
                import_regional_data,
                "download_municipalities",
                lambda region: b'[{"id": 3302700, "nome": "Marica"}]',
            )
            monkeypatch.setattr(sys, "argv", ["ingestion_worker", "--once"])

            ingestion_worker.main()

            run = next(run for run in list_runs(connection) if run["id"] == run_id)
            assert run["status"] == "succeeded"
            assert run["counts"] == {"municipalities": 1}
            assert len(run["source_fingerprint"]) == 64
            assert claim_run(connection) is None
    finally:
        engine.dispose()
