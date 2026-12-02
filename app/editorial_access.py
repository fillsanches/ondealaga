from argparse import ArgumentParser

from sqlalchemy import text

from app.infrastructure.accounts import account_engine


def main() -> None:
    parser = ArgumentParser(description="Gerenciar o acesso à revisão editorial.")
    parser.add_argument("action", choices=("grant", "revoke"))
    parser.add_argument("account_id", type=int)
    args = parser.parse_args()
    with account_engine().begin() as connection:
        account = connection.execute(
            text(
                "UPDATE accounts SET can_review = :allowed WHERE id = :id RETURNING id"
            ),
            {"allowed": args.action == "grant", "id": args.account_id},
        ).scalar_one_or_none()
        if account is None:
            parser.error("Conta não encontrada.")
    print(f"Permissão editorial atualizada para a conta {account}.")


if __name__ == "__main__":
    main()
