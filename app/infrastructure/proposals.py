from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping

from app.domain.proposals import OccurrenceProposal


def insert_proposal(connection: Connection, proposal: OccurrenceProposal) -> int:
    proposal_id = connection.execute(
        text(
            """
            INSERT INTO occurrence_proposals (
                locality_id, event_type, occurred_year, occurred_month,
                occurred_day, location_label, origin
            ) VALUES (
                :locality_id, :event_type, :occurred_year, :occurred_month,
                :occurred_day, :location_label, :origin
            ) RETURNING id
            """
        ),
        {
            "locality_id": proposal.locality_id,
            "event_type": proposal.event_type,
            "occurred_year": proposal.occurred_year,
            "occurred_month": proposal.occurred_month,
            "occurred_day": proposal.occurred_day,
            "location_label": proposal.location_label,
            "origin": proposal.origin,
        },
    ).scalar_one()
    if proposal.evidence:
        connection.execute(
            text(
                """
                INSERT INTO proposal_evidence (proposal_id, source_id, original_url)
                VALUES (:proposal_id, :source_id, :original_url)
                ON CONFLICT (proposal_id, source_id, original_url) DO NOTHING
                """
            ),
            [
                {
                    "proposal_id": proposal_id,
                    "source_id": item.source_id,
                    "original_url": item.original_url,
                }
                for item in proposal.evidence
            ],
        )
    return proposal_id


def list_pending_proposals(
    connection: Connection, *, after_id: int = 0
) -> list[RowMapping]:
    return list(
        connection.execute(
            text(
                """
                SELECT p.id, l.name AS locality, l.subdivision_code, l.country_code,
                       p.event_type, p.occurred_year, p.occurred_month, p.occurred_day,
                       p.location_label, p.submitted_at
                FROM occurrence_proposals p
                JOIN localities l ON l.id = p.locality_id
                WHERE p.status = 'pending' AND p.id > :after_id
                ORDER BY p.id
                LIMIT 50
                """
            ),
            {"after_id": after_id},
        ).mappings()
    )


def get_proposal(connection: Connection, proposal_id: int) -> RowMapping | None:
    return (
        connection.execute(
            text(
                """
                SELECT p.id, p.locality_id, l.name AS locality, l.subdivision_code,
                       l.country_code, p.event_type, p.occurred_year, p.occurred_month,
                       p.occurred_day, p.location_label, p.submitted_at, p.status,
                       imported.evidence_text AS import_evidence,
                       community.description AS community_description, community.scope AS community_scope,
                       COALESCE((
                           SELECT json_agg(
                               json_build_object('source_id', s.id, 'source', s.name,
                                                 'original_url', e.original_url)
                               ORDER BY s.id, e.original_url
                           )
                           FROM proposal_evidence e
                           JOIN sources s ON s.id = e.source_id
                           WHERE e.proposal_id = p.id
                       ), '[]'::json) AS evidence,
                       CASE WHEN d.proposal_id IS NOT NULL THEN json_build_object(
                           'outcome', d.outcome, 'reviewer', d.reviewer,
                           'reason', d.reason, 'decided_at', d.decided_at,
                           'occurrence_id', d.occurrence_id
                       ) END AS decision
                FROM occurrence_proposals p
                JOIN localities l ON l.id = p.locality_id
                LEFT JOIN editorial_decisions d ON d.proposal_id = p.id
                LEFT JOIN imported_occurrence_proposals imported ON imported.proposal_id = p.id
                LEFT JOIN community_reports community ON community.proposal_id = p.id
                WHERE p.id = :id
                """
            ),
            {"id": proposal_id},
        )
        .mappings()
        .one_or_none()
    )
