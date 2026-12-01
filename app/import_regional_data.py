import os
import re
from argparse import ArgumentParser
from pathlib import Path

from sqlalchemy import create_engine

from app.infrastructure.brazil_data import (
    ATLAS_FILE,
    REGIONS,
    download,
    read_atlas,
    read_municipalities,
)
from app.infrastructure.database import database_url
from app.infrastructure.gemini_floods import DEFAULT_MODEL, extract_events
from app.infrastructure.regional_import import import_events, import_municipalities


def main() -> None:
    parser = ArgumentParser(description="Importar municípios e propostas por região.")
    commands = parser.add_subparsers(dest="command", required=True)
    catalog = commands.add_parser("ibge", help="Cadastrar municípios do IBGE.")
    atlas = commands.add_parser("atlas", help="Carregar propostas do Atlas Digital.")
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
        if args.command == "ibge":
            data = args.file.read_bytes() if args.file else None
            municipalities = read_municipalities(args.region, data)
            print(f"{len(municipalities)} municípios validados para {args.region}.")
        else:
            code = args.municipality
            _, states = REGIONS[args.region]
            if code and (
                not re.fullmatch(r"[0-9]{7}", code) or code[:2] not in states.values()
            ):
                raise ValueError("Informe um código IBGE de município da região.")
            if args.command == "atlas":
                data = (
                    args.file.read_bytes()
                    if args.file
                    else download(ATLAS_FILE, 40_000_000)
                )
                events, skipped = read_atlas(data, args.region, code)
            else:
                key = os.getenv("GEMINI_API_KEY")
                if not key:
                    raise ValueError("Configure GEMINI_API_KEY para usar o extrator.")
                municipality = next(
                    (
                        item
                        for item in read_municipalities(args.region)
                        if item.code == code
                    ),
                    None,
                )
                if municipality is None or not args.source.strip():
                    raise ValueError(
                        "Informe um município existente no IBGE e o nome da fonte."
                    )
                events = extract_events(
                    args.file.read_text(encoding="utf-8-sig"),
                    municipality,
                    args.source.strip(),
                    args.url,
                    key,
                    args.model,
                )
                skipped = 0
            print(f"{len(events)} candidatos; {skipped} linhas inválidas no recorte.")
        if args.dry_run:
            if args.command == "gemini":
                for event in events:
                    print(event.evidence)
            return

        engine = create_engine(database_url())
        try:
            with engine.begin() as connection:
                if args.command == "ibge":
                    import_municipalities(connection, municipalities)
                else:
                    created, repeated, missing = import_events(connection, events)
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
    except (KeyError, OSError, TypeError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
