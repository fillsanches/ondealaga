from typing import Protocol

from app.domain.editorial_review import ProposalStatus, ReviewOutcome, review_proposal


class ReviewStore(Protocol):
    def lock_proposal(self, proposal_id: int) -> tuple[ProposalStatus, bool] | None: ...

    def publish_occurrence(self, proposal_id: int) -> int: ...

    def record_decision(
        self,
        proposal_id: int,
        status: ProposalStatus,
        reviewer: str,
        reason: str,
        occurrence_id: int | None,
    ) -> None: ...


def decide_proposal(
    store: ReviewStore,
    proposal_id: int,
    outcome: ReviewOutcome,
    *,
    reviewer: str,
    reason: str,
) -> int | None:
    """Review a proposal within the caller's database transaction."""
    reviewer = reviewer.strip()
    reason = reason.strip()
    if not reviewer:
        raise ValueError("Informe o identificador do revisor.")

    proposal = store.lock_proposal(proposal_id)
    if proposal is None:
        raise ValueError(f"Proposta {proposal_id} não encontrada.")

    status, has_evidence = proposal
    status = review_proposal(status, outcome, has_evidence=has_evidence, reason=reason)
    occurrence_id = None
    if status is ProposalStatus.APPROVED:
        occurrence_id = store.publish_occurrence(proposal_id)
    store.record_decision(proposal_id, status, reviewer, reason, occurrence_id)
    return occurrence_id
