import json
import os
import sys
from contextlib import nullcontext
from unittest.mock import Mock

import pytest
from sqlalchemy import Engine, create_engine, text

from app import inspect_proposals, review_proposal, submit_proposal
from app.infrastructure.database import database_url


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_editorial_commands_from_submission_to_publication(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            locality_id = connection.execute(
                text(
                    "INSERT INTO localities (name, country_code) "
                    "VALUES ('CLI test locality', 'BR') RETURNING id"
                )
            ).scalar_one()
            source_id = connection.execute(
                text("INSERT INTO sources (name) VALUES ('CLI source') RETURNING id")
            ).scalar_one()

            # Share the real connection so closing it rolls back all test data.
            cli_engine = Mock(spec=Engine)
            cli_engine.begin.side_effect = lambda: nullcontext(connection)
            cli_engine.connect.side_effect = lambda: nullcontext(connection)
            for command in (submit_proposal, inspect_proposals, review_proposal):
                monkeypatch.setattr(command, "create_engine", lambda _: cli_engine)

            evidence_url = "https://example.org/editorial-cli-report"
            submit_args = [
                "submit_proposal",
                "--locality-id",
                str(locality_id),
                "--event-type",
                "flood",
                "--year",
                "2026",
                "--month",
                "3",
                "--evidence",
                str(source_id),
                evidence_url,
            ]
            monkeypatch.setattr(sys, "argv", submit_args)
            submit_proposal.main()
            assert "salva como pendente" in capsys.readouterr().out

            proposal_id = connection.execute(
                text("SELECT id FROM occurrence_proposals WHERE locality_id = :id"),
                {"id": locality_id},
            ).scalar_one()
            queue_args = ["inspect_proposals", "--after-id", str(proposal_id - 1)]
            detail_args = ["inspect_proposals", "--proposal-id", str(proposal_id)]
            monkeypatch.setattr(sys, "argv", queue_args)
            inspect_proposals.main()
            pending = json.loads(capsys.readouterr().out)
            assert [proposal["id"] for proposal in pending] == [proposal_id]

            monkeypatch.setattr(sys, "argv", detail_args)
            inspect_proposals.main()
            details = json.loads(capsys.readouterr().out)
            assert details["status"] == "pending"
            assert details["evidence"][0]["original_url"] == evidence_url

            review_args = [
                "review_proposal",
                "--proposal-id",
                str(proposal_id),
                "--outcome",
                "approve",
                "--reviewer",
                "test-reviewer",
                "--reason",
                "Publication confirmed by the source.",
            ]
            monkeypatch.setattr(sys, "argv", review_args)
            review_proposal.main()
            assert "aprovada" in capsys.readouterr().out

            monkeypatch.setattr(sys, "argv", detail_args)
            inspect_proposals.main()
            details = json.loads(capsys.readouterr().out)
            assert details["status"] == "approved"
            assert details["decision"]["reviewer"] == "test-reviewer"
            published = connection.execute(
                text("SELECT original_url FROM evidence WHERE occurrence_id = :id"),
                {"id": details["decision"]["occurrence_id"]},
            ).scalar_one()
            assert published == evidence_url
    finally:
        engine.dispose()
