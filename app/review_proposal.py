from argparse import ArgumentParser

from sqlalchemy import create_engine

from app.application.editorial_review import decide_proposal
from app.domain.editorial_review import ReviewOutcome
from app.infrastructure.database import database_url
from app.infrastructure.editorial_review import PostgresReviewStore


def main() -> None:
    parser = ArgumentParser(description="Registrar uma decisão editorial.")
    parser.add_argument("--proposal-id", type=int, required=True)
    parser.add_argument(
        "--outcome", type=ReviewOutcome, choices=list(ReviewOutcome), required=True
    )
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--reason", required=True)
    args = parser.parse_args()

    engine = create_engine(database_url())
    try:
        with engine.begin() as connection:
            occurrence_id = decide_proposal(
                PostgresReviewStore(connection),
                args.proposal_id,
                args.outcome,
                reviewer=args.reviewer,
                reason=args.reason,
            )
    except ValueError:
        parser.error(
            "A proposta deve existir e estar pendente. Informe revisor e "
            "justificativa e, para aprovar, associe uma evidência."
        )
    finally:
        engine.dispose()

    if occurrence_id is None:
        print(f"Proposta {args.proposal_id} rejeitada.")
    else:
        print(f"Proposta {args.proposal_id} aprovada.")
        print(f"Ocorrência {occurrence_id} publicada.")


if __name__ == "__main__":
    main()
