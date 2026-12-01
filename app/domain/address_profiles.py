"""Country-specific aliases for public address search."""

ADDRESS_PROFILES = {
    "BR": {"tokens": {"av": "avenida", "r": "rua"}},
    "US": {
        "suffixes": {
            "av": "avenue",
            "ave": "avenue",
            "blvd": "boulevard",
            "ct": "court",
            "dr": "drive",
            "hwy": "highway",
            "ln": "lane",
            "rd": "road",
            "st": "street",
        },
    },
    "ES": {
        "tokens": {
            "av": "avenida",
            "avd": "avenida",
            "avda": "avenida",
            "c": "calle",
            "cl": "calle",
            "pl": "plaza",
            "pza": "plaza",
        },
    },
}


def enabled_search_countries(primary: str, enabled: str) -> list[str]:
    primary = primary.strip().upper()
    enabled = enabled.strip().upper()
    if primary not in ADDRESS_PROFILES:
        raise ValueError(f"Unsupported primary search country: {primary!r}")

    requested = [primary]
    if enabled == "ALL":
        requested = list(ADDRESS_PROFILES)
    elif enabled:
        requested = [code.strip() for code in enabled.split(",")]
    if any(code not in ADDRESS_PROFILES for code in requested):
        raise ValueError("SEARCH_COUNTRIES contains an unsupported country")
    if primary not in requested:
        raise ValueError("SEARCH_PRIMARY_COUNTRY must be enabled in SEARCH_COUNTRIES")

    return list(dict.fromkeys([primary, *requested]))
