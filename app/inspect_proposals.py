import json
from argparse import ArgumentParser

from sqlalchemy import create_engine

from app.infrastructure.database import database_url
from app.infrastructure.proposals import get_proposal, list_pending_proposals


def main() -> None:
    parser = ArgumentParser(description="Consultar propostas de alagamento.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--proposal-id", type=int, help="Exibir detalhes da proposta.")
    mode.add_argument("--after-id", type=int, default=0, help="Listar após este ID.")
    args = parser.parse_args()

    if args.proposal_id is not None and args.proposal_id < 1:
        parser.error("Informe um ID de proposta positivo.")
    if args.after_id < 0:
        parser.error("Informe um ID inicial maior ou igual a zero.")

    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            if args.proposal_id is None:
                proposals = list_pending_proposals(connection, after_id=args.after_id)
                result = [dict(proposal) for proposal in proposals]
            else:
                proposal = get_proposal(connection, args.proposal_id)
                if proposal is None:
                    parser.error(f"Proposta {args.proposal_id} não encontrada.")
                result = dict(proposal)
    finally:
        engine.dispose()

    print(json.dumps(result, ensure_ascii=False, indent=2, default=str))


if __name__ == "__main__":
    main()
