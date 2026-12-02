import os
import re
from argparse import ArgumentParser, Namespace
from hashlib import sha256
from pathlib import Path

from sqlalchemy import create_engine

from app.infrastructure.brazil_data import (
    ATLAS_FILE,
    REGIONS,
    ImportedEvent,
    Municipality,
    download,
    download_municipalities,
    read_atlas,
    read_municipalities,
)
from app.infrastructure.database import database_url
from app.infrastructure.gemini_floods import DEFAULT_MODEL, extract_events
from app.infrastructure.ingestion_runs import finish_run, list_runs, start_run
from app.infrastructure.regional_import import import_events, import_municipalities


def main() -> None:
    parser = ArgumentParser(description="Importar municípios e propostas por região.")
    commands = parser.add_subparsers(dest="command", required=True)
    catalog = commands.add_parser("ibge", help="Cadastrar municípios do IBGE.")
    atlas = commands.add_parser("atlas", help="Carregar propostas do Atlas Digital.")
    commands.add_parser("runs", help="Mostrar as últimas 50 execuções.")
    gemini = commands.add_parser(
        "gemini", help="Extrair propostas de um texto público."
    )
    for command in (catalog, atlas, gemini):
        command.add_argument("--region", choices=list(REGIONS), default="sudeste")
        command.add_argument(
            "--dry-run", action="store_true", help="Validar sem gravar."
        )
    catalog.add_argument("--file", type=Path, help="JSON salvo da API do IBGE.")
    atlas.add_argument("--file", type=Path, help="CSV oficial baixado do Atlas.")
    atlas.add_argument("--municipality", help="Código IBGE para filtrar a importação.")
    gemini.add_argument(
        "--municipality", required=True, help="Código IBGE do município."
    )
    gemini.add_argument(
        "--file", type=Path, required=True, help="Texto da fonte, em UTF-8."
    )
    gemini.add_argument("--source", required=True, help="Nome da fonte original.")
    gemini.add_argument("--url", required=True, help="URL pública da evidência.")
    gemini.add_argument("--model", default=os.getenv("GEMINI_MODEL", DEFAULT_MODEL))
    args = parser.parse_args()

    try:
        if args.command == "runs":
            show_runs()
        else:
            execute_import(args)
    except (KeyError, OSError, TypeError, ValueError) as error:
        parser.error(str(error))


def show_runs() -> None:
    engine = create_engine(database_url())
    try:
        with engine.connect() as connection:
            for run in list_runs(connection):
                print(
                    f"#{run['id']} {run['connector']} {run['region']} "
                    f"{run['municipality_code'] or '-'} {run['status']} "
                    f"{run['started_at']} {run['counts'] or run['failure_type'] or '-'}"
                )
    finally:
        engine.dispose()


def prepare_import(
    args: Namespace,
) -> tuple[list[Municipality], list[ImportedEvent], int, str]:
    if args.command == "ibge":
        data = (
            args.file.read_bytes()
            if args.file
            else download_municipalities(args.region)
        )
        return read_municipalities(args.region, data), [], 0, sha256(data).hexdigest()

    code = args.municipality
    if args.command == "atlas":
        data = args.file.read_bytes() if args.file else download(ATLAS_FILE, 40_000_000)
        events, skipped = read_atlas(data, args.region, code)
        return [], events, skipped, sha256(data).hexdigest()

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise ValueError("Configure GEMINI_API_KEY para usar o extrator.")
    municipality = next(
        (item for item in read_municipalities(args.region) if item.code == code), None
    )
    if municipality is None or not args.source.strip():
        raise ValueError("Informe um município existente no IBGE e o nome da fonte.")
    data = args.file.read_bytes()
    events = extract_events(
        data.decode("utf-8-sig"),
        municipality,
        args.source.strip(),
        args.url,
        key,
        args.model,
    )
    return [], events, 0, sha256(data).hexdigest()


def validate_municipality(region: str, code: str | None) -> None:
    if code is not None:
        _, states = REGIONS[region]
        if not re.fullmatch(r"[0-9]{7}", code) or code[:2] not in states.values():
            raise ValueError("Informe um código IBGE de município da região.")


def execute_import(args: Namespace, *, run_id: int | None = None) -> None:
    validate_municipality(args.region, getattr(args, "municipality", None))
    if args.dry_run:
        municipalities, events, skipped, _ = prepare_import(args)
        print_preview(args, municipalities, events, skipped)
        if args.command == "gemini":
            for event in events:
                print(event.evidence)
        return

    engine = create_engine(database_url())
    try:
        if run_id is None:
            with engine.begin() as connection:
                run_id = start_run(
                    connection,
                    args.command,
                    args.region,
                    getattr(args, "municipality", None),
                    getattr(args, "model", None),
                )
        print(f"Execução #{run_id}.", flush=True)
        fingerprint = None
        try:
            municipalities, events, skipped, fingerprint = prepare_import(args)
            print_preview(args, municipalities, events, skipped)
            with engine.begin() as connection:
                if args.command == "ibge":
                    import_municipalities(connection, municipalities)
                    counts = {"municipalities": len(municipalities)}
                else:
                    created, repeated, missing = import_events(connection, events)
                    counts = {
                        "created": len(created),
                        "repeated": repeated,
                        "missing": missing,
                        "invalid": skipped,
                    }
                finish_run(connection, run_id, fingerprint, counts=counts)
        except (Exception, KeyboardInterrupt) as error:
            with engine.begin() as connection:
                finish_run(
                    connection, run_id, fingerprint, failure_type=type(error).__name__
                )
            raise
    finally:
        engine.dispose()

    if args.command == "ibge":
        print("Catálogo disponível na busca por cidade.")
    else:
        print(
            f"{len(created)} propostas pendentes; {repeated} repetidas; {missing} sem município cadastrado."
        )
        if created:
            print(f"IDs criados: {created[0]} a {created[-1]}.")


def print_preview(
    args: Namespace,
    municipalities: list[Municipality],
    events: list[ImportedEvent],
    skipped: int,
) -> None:
    if args.command == "ibge":
        print(f"{len(municipalities)} municípios validados para {args.region}.")
    else:
        print(f"{len(events)} candidatos; {skipped} linhas inválidas no recorte.")


if __name__ == "__main__":
    main()
