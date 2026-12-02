import csv
import io
import json
import re
from dataclasses import dataclass
from datetime import datetime
from urllib.request import urlopen

REGIONS = {
    "norte": (
        1,
        {
            "AC": "12",
            "AP": "16",
            "AM": "13",
            "PA": "15",
            "RO": "11",
            "RR": "14",
            "TO": "17",
        },
    ),
    "nordeste": (
        2,
        {
            "AL": "27",
            "BA": "29",
            "CE": "23",
            "MA": "21",
            "PB": "25",
            "PE": "26",
            "PI": "22",
            "RN": "24",
            "SE": "28",
        },
    ),
    "sudeste": (3, {"ES": "32", "MG": "31", "RJ": "33", "SP": "35"}),
    "sul": (4, {"PR": "41", "RS": "43", "SC": "42"}),
    "centro-oeste": (5, {"DF": "53", "GO": "52", "MT": "51", "MS": "50"}),
}
ATLAS_URL = "https://atlasdigital.mdr.gov.br/paginas/downloads.xhtml"
ATLAS_FILE = (
    "https://atlasdigital.mdr.gov.br/arquivos/2026/"
    "BD_Atlas_1991_2025_v1.1_2026.08.06_Consolidado.csv"
)
ATLAS_SOURCE = "Atlas Digital de Desastres no Brasil (Sedec/MIDR)"
FLOOD_TYPES = {"12100": "inundation", "12200": "flash_flood", "12300": "flood"}


@dataclass(frozen=True)
class Municipality:
    code: str
    name: str
    state: str


@dataclass(frozen=True)
class ImportedEvent:
    key: str
    code: str
    event_type: str
    date_parts: tuple[int, int | None, int | None]
    location: str | None
    source: str
    url: str
    evidence: str


def download(url: str, limit: int) -> bytes:
    with urlopen(url, timeout=60) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("A resposta da fonte excede o tamanho aceito.")
    return data


def download_municipalities(region: str) -> bytes:
    region_id, _ = REGIONS[region]
    url = f"https://servicodados.ibge.gov.br/api/v1/localidades/regioes/{region_id}/municipios"
    return download(url, 8_000_000)


def read_municipalities(region: str, data: bytes | None = None) -> list[Municipality]:
    _, states = REGIONS[region]
    if data is None:
        data = download_municipalities(region)
    entries = json.loads(data)
    if not isinstance(entries, list) or not entries:
        raise ValueError("O catálogo do IBGE está vazio ou em formato inválido.")
    by_prefix = {prefix: state for state, prefix in states.items()}
    municipalities = {}
    for entry in entries:
        code = str(entry["id"])
        name = entry["nome"].strip()
        if not re.fullmatch(r"[0-9]{7}", code) or code[:2] not in by_prefix or not name:
            raise ValueError(f"Município fora da região ou inválido: {code}.")
        municipality = Municipality(code, name, by_prefix[code[:2]])
        if code in municipalities and municipalities[code] != municipality:
            raise ValueError(f"Código IBGE com dados divergentes: {code}.")
        municipalities[code] = municipality
    return list(municipalities.values())


def read_atlas(
    data: bytes, region: str, municipality: str | None = None
) -> tuple[list[ImportedEvent], int]:
    try:
        content = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        content = data.decode("cp1252")
    rows = csv.DictReader(io.StringIO(content, newline=""), delimiter=";")
    required = {
        "Protocolo_S2iD",
        "Cod_IBGE_Mun",
        "Sigla_UF",
        "Cod_Cobrade",
        "Data_Evento",
    }
    if not required.issubset(rows.fieldnames or []):
        raise ValueError("O CSV não tem as colunas esperadas do Atlas Digital.")
    _, states = REGIONS[region]
    events = []
    skipped = 0
    for row in rows:
        state = (row["Sigla_UF"] or "").strip()
        code = (row["Cod_IBGE_Mun"] or "").strip()
        event_type = FLOOD_TYPES.get((row["Cod_Cobrade"] or "").strip())
        if (
            state not in states
            or not event_type
            or (municipality and code != municipality)
        ):
            continue
        protocol = (row["Protocolo_S2iD"] or "").strip()
        raw_date = (row["Data_Evento"] or "").strip()
        try:
            occurred = datetime.strptime(raw_date, "%d/%m/%Y").date()
        except ValueError:
            skipped += 1
            continue
        if not protocol or not re.fullmatch(states[state] + r"[0-9]{5}", code):
            skipped += 1
            continue
        events.append(
            ImportedEvent(
                f"atlas:{protocol}:{code}",
                code,
                event_type,
                (occurred.year, occurred.month, occurred.day),
                None,
                ATLAS_SOURCE,
                ATLAS_URL,
                f"Protocolo S2iD: {protocol}; COBRADE: {row['Cod_Cobrade']}; data: {raw_date}.",
            )
        )
    return events, skipped
