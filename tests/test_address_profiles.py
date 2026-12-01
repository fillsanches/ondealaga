import pytest

from app.domain.address_profiles import enabled_search_countries


@pytest.mark.parametrize(
    ("primary", "requested", "expected"),
    [
        ("BR", "", ["BR"]),
        ("ES", "", ["ES"]),
        ("us", " es, br, us, es ", ["US", "ES", "BR"]),
        ("US", "all", ["US", "BR", "ES"]),
    ],
)
def test_enabled_countries_are_normalized_with_primary_first(
    primary: str, requested: str, expected: list[str]
) -> None:
    assert enabled_search_countries(primary, requested) == expected


@pytest.mark.parametrize(
    ("primary", "requested"),
    [("PT", ""), ("BR", "US,ES"), ("BR", "BR,XX"), ("BR", "BR,")],
)
def test_invalid_country_configuration_is_rejected(
    primary: str, requested: str
) -> None:
    with pytest.raises(ValueError):
        enabled_search_countries(primary, requested)
