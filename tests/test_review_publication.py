import os

import pytest
from sqlalchemy import create_engine, text

from app.application.editorial_review import decide_proposal
from app.domain.editorial_review import ProposalStatus, ReviewOutcome
from app.domain.proposals import OccurrenceProposal, ProposalEvidence
from app.infrastructure.database import database_url
from app.infrastructure.editorial_review import PostgresReviewStore
from app.infrastructure.proposals import insert_proposal

pytestmark = pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)


@pytest.mark.parametrize(
    ("outcome", "expected_status"),
    [
        (ReviewOutcome.APPROVE, ProposalStatus.APPROVED),
        (ReviewOutcome.REJECT, ProposalStatus.REJECTED),
    ],
)
def test_review_records_decision_and_publishes_only_on_approval(
    outcome: ReviewOutcome, expected_status: ProposalStatus
) -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            locality = connection.execute(
                text(
                    "INSERT INTO localities (name, country_code) "
                    "VALUES ('Review test', 'BR') RETURNING id"
                )
            ).scalar_one()
            source = connection.execute(
                text("INSERT INTO sources (name) VALUES ('Review source') RETURNING id")
            ).scalar_one()
            original_url = "https://example.org/review-report"
            evidence = ()
            if outcome is ReviewOutcome.APPROVE:
                evidence = (ProposalEvidence(source, original_url),)
            proposal = OccurrenceProposal(locality, "flood", 2026, 3, evidence=evidence)
            proposal_id = insert_proposal(connection, proposal)
            store = PostgresReviewStore(connection)

            if outcome is ReviewOutcome.REJECT:
                with pytest.raises(ValueError, match="Evidence is required"):
                    decide_proposal(
                        store,
                        proposal_id,
                        ReviewOutcome.APPROVE,
                        reviewer="reviewer-one",
                        reason="Check evidence.",
                    )

            occurrence_id = decide_proposal(
                store,
                proposal_id,
                outcome,
                reviewer="reviewer-one",
                reason="Reviewed against the report.",
            )
            history = connection.execute(
                text(
                    """
                    SELECT p.status, d.outcome, d.reviewer, d.reason, d.decided_at,
                           d.occurrence_id
                    FROM occurrence_proposals p
                    JOIN editorial_decisions d ON d.proposal_id = p.id
                    WHERE p.id = :id
                    """
                ),
                {"id": proposal_id},
            ).one()
            assert history.outcome == history.status == expected_status
            assert history.reviewer == "reviewer-one"
            assert history.reason == "Reviewed against the report."
            assert history.decided_at.utcoffset() is not None
            assert history.occurrence_id == occurrence_id

            with pytest.raises(ValueError, match="Only pending proposals"):
                decide_proposal(
                    store,
                    proposal_id,
                    outcome,
                    reviewer="reviewer-two",
                    reason="Repeated attempt.",
                )

            published = connection.execute(
                text(
                    """
                    SELECT o.id, o.occurred_year, o.occurred_month, o.occurred_day,
                           e.original_url
                    FROM occurrences o LEFT JOIN evidence e ON e.occurrence_id = o.id
                    WHERE o.locality_id = :id
                    """
                ),
                {"id": locality},
            ).all()
            if outcome is ReviewOutcome.APPROVE:
                assert occurrence_id is not None
                assert published == [(occurrence_id, 2026, 3, None, original_url)]
            else:
                assert occurrence_id is None
                assert published == []
    finally:
        engine.dispose()
