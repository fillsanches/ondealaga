from dataclasses import replace
from uuid import UUID

from sqlalchemy import Connection, text

from app.domain.proposals import OccurrenceProposal, ProposalEvidence
from app.infrastructure.proposals import insert_proposal


class ReportLimitReached(Exception):
    pass


def store_community_report(
    connection: Connection,
    proposal: OccurrenceProposal,
    account_id: int,
    request_id: UUID,
    scope: str,
    description: str,
    evidence_url: str | None,
) -> int | None:
    account = connection.execute(
        text("SELECT id FROM accounts WHERE id = :id FOR UPDATE"), {"id": account_id}
    ).scalar_one_or_none()
    if account is None:
        return None
    existing = connection.execute(
        text(
            "SELECT proposal_id FROM community_reports WHERE account_id = :account AND request_id = :request"
        ),
        {"account": account_id, "request": request_id},
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    recent = connection.execute(
        text("""
            SELECT count(*) FROM community_reports
            WHERE account_id = :account AND submitted_at > now() - interval '24 hours'
        """),
        {"account": account_id},
    ).scalar_one()
    if recent >= 10:
        raise ReportLimitReached
    locality = connection.execute(
        text("SELECT id FROM localities WHERE id = :id FOR KEY SHARE"),
        {"id": proposal.locality_id},
    ).scalar_one_or_none()
    if locality is None:
        return None
    if evidence_url:
        connection.execute(text("SELECT pg_advisory_xact_lock(724331, 3)"))
        source_id = connection.execute(
            text("SELECT min(id) FROM sources WHERE name = 'Relato da comunidade'")
        ).scalar_one()
        if source_id is None:
            source_id = connection.execute(
                text(
                    "INSERT INTO sources (name) VALUES ('Relato da comunidade') RETURNING id"
                )
            ).scalar_one()
        proposal = replace(
            proposal, evidence=(ProposalEvidence(source_id, evidence_url),)
        )
    proposal_id = insert_proposal(connection, proposal)
    connection.execute(
        text("""
            INSERT INTO community_reports (proposal_id, account_id, request_id, scope, description)
            VALUES (:proposal, :account, :request, :scope, :description)
        """),
        {
            "proposal": proposal_id,
            "account": account_id,
            "request": request_id,
            "scope": scope,
            "description": description,
        },
    )
    return proposal_id
