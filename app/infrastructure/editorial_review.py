from sqlalchemy import Connection, text

from app.domain.editorial_review import ProposalStatus


class PostgresReviewStore:
    def __init__(self, connection: Connection) -> None:
        self.connection = connection

    def lock_proposal(self, proposal_id: int) -> tuple[ProposalStatus, bool] | None:
        row = self.connection.execute(
            text(
                """
                SELECT status, EXISTS (
                    SELECT 1 FROM proposal_evidence WHERE proposal_id = :id
                ) AS has_evidence
                FROM occurrence_proposals WHERE id = :id
                FOR UPDATE
                """
            ),
            {"id": proposal_id},
        ).one_or_none()
        if row is None:
            return None
        return ProposalStatus(row.status), row.has_evidence

    def publish_occurrence(self, proposal_id: int) -> int:
        occurrence_id = self.connection.execute(
            text(
                """
                INSERT INTO occurrences (
                    locality_id, event_type, occurred_year, occurred_month,
                    occurred_day, location_label, origin
                )
                SELECT locality_id, event_type, occurred_year, occurred_month,
                       occurred_day, location_label, origin
                FROM occurrence_proposals WHERE id = :id
                RETURNING id
                """
            ),
            {"id": proposal_id},
        ).scalar_one()
        self.connection.execute(
            text(
                """
                INSERT INTO evidence (occurrence_id, source_id, original_url)
                SELECT :occurrence_id, source_id, original_url
                FROM proposal_evidence WHERE proposal_id = :proposal_id
                """
            ),
            {"occurrence_id": occurrence_id, "proposal_id": proposal_id},
        )
        return occurrence_id

    def record_decision(
        self,
        proposal_id: int,
        status: ProposalStatus,
        reviewer: str,
        reason: str,
        occurrence_id: int | None,
    ) -> None:
        self.connection.execute(
            text(
                """
                INSERT INTO editorial_decisions (
                    proposal_id, outcome, reviewer, reason, occurrence_id
                ) VALUES (:proposal_id, :status, :reviewer, :reason, :occurrence_id)
                """
            ),
            {
                "proposal_id": proposal_id,
                "status": status.value,
                "reviewer": reviewer,
                "reason": reason,
                "occurrence_id": occurrence_id,
            },
        )
        self.connection.execute(
            text("UPDATE occurrence_proposals SET status = :status WHERE id = :id"),
            {"status": status.value, "id": proposal_id},
        )
