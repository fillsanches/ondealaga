from argparse import ArgumentParser, Namespace
from time import sleep

from sqlalchemy import create_engine

from app.import_regional_data import execute_import
from app.infrastructure.database import database_url
from app.infrastructure.ingestion_runs import claim_run


def main() -> None:
    parser = ArgumentParser(description="Processar importações enfileiradas.")
    parser.add_argument(
        "--once", action="store_true", help="Processar uma execução e sair."
    )
    args = parser.parse_args()
    engine = create_engine(database_url(), pool_pre_ping=True)
    try:
        while True:
            with engine.begin() as connection:
                run = claim_run(connection)
            if run:
                parameters = Namespace(
                    command=run["connector"],
                    region=run["region"],
                    municipality=run["municipality_code"],
                    file=None,
                    dry_run=False,
                )
                try:
                    execute_import(parameters, run_id=run["id"])
                except Exception as error:
                    print(
                        f"Execução #{run['id']} falhou ({type(error).__name__}).",
                        flush=True,
                    )
                    if args.once:
                        raise
            if args.once:
                return
            if run is None:
                sleep(3)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
