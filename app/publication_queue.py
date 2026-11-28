import json
from argparse import ArgumentParser

from sqlalchemy import create_engine

from app.application.editorial_review import decide_proposal
from app.domain.editorial_review import ProposalStatus, ReviewOutcome
from app.infrastructure.database import database_url
from app.infrastructure.editorial_review import PostgresReviewStore
from app.infrastructure.proposals import get_proposal, list_pending_proposals


def main() -> None:
    parser = ArgumentParser(description="Revisar a fila e confirmar uma publicação.")
    parser.add_argument("--reviewer", required=True, help="Identificador do revisor.")
    parser.add_argument("--after-id", type=int, default=0, help="Listar após este ID.")
    args = parser.parse_args()
    if not args.reviewer.strip():
        parser.error("Informe o identificador do revisor.")
    if args.after_id < 0:
        parser.error("Informe um ID inicial maior ou igual a zero.")

    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            pending = list_pending_proposals(connection, after_id=args.after_id)
        if not pending:
            print("Nenhuma proposta pendente neste recorte da fila.")
            return

        print("Propostas pendentes")
        proposal_ids = {str(row["id"]): row["id"] for row in pending}
        for row in pending:
            print(f"{row['id']} | {row['locality']} | {row['event_type']}")
        selected = input("ID da proposta para revisar [Enter para sair]: ").strip()
        if not selected:
            return
        proposal_id = proposal_ids.get(selected)
        if proposal_id is None:
            parser.error("Escolha um ID exibido na fila.")

        with engine.connect() as connection:
            proposal = get_proposal(connection, proposal_id)
        if proposal is None or proposal["status"] != ProposalStatus.PENDING:
            parser.error("A proposta não está mais pendente. Consulte a fila.")
        print(json.dumps(dict(proposal), ensure_ascii=False, indent=2, default=str))
        if not proposal["evidence"]:
            print("A proposta precisa de evidência para ser publicada.")
            return

        reason = input("Justificativa da aprovação [Enter para sair]: ").strip()
        answer = input("Publicar esta ocorrência? [s/N] ") if reason else ""
        if answer.strip().casefold() not in ("s", "sim"):
            print("Publicação cancelada. A proposta segue disponível na fila.")
            return

        try:
            with engine.begin() as connection:
                occurrence_id = decide_proposal(
                    PostgresReviewStore(connection),
                    proposal_id,
                    ReviewOutcome.APPROVE,
                    reviewer=args.reviewer,
                    reason=reason,
                )
        except ValueError:
            parser.error("A proposta mudou durante a revisão. Consulte a fila.")
        print(f"Ocorrência {occurrence_id} publicada.")
    except (EOFError, KeyboardInterrupt):
        print("\nRevisão interrompida. Consulte a fila para verificar o estado.")
        raise SystemExit(130) from None
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
