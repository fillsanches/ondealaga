from calendar import monthrange
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True, slots=True)
class OccurrencePeriod:
    starts_on: date
    ends_on: date
    first_month: int | None
    last_month: int | None


def occurrence_period(
    year: int, month: int | None, end_year: int | None, end_month: int | None
) -> OccurrencePeriod:
    if end_year is None and end_month is not None:
        raise ValueError("Informe o ano final.")

    first_month = month
    last_year = year if end_year is None else end_year
    last_month = month
    if end_year is not None:
        first_month = None if month == 1 else month
        last_month = None if end_month == 12 else end_month

    starts_on = date(year, first_month or 1, 1)
    final_month = last_month or 12
    ends_on = date(last_year, final_month, monthrange(last_year, final_month)[1])
    if ends_on < starts_on:
        raise ValueError("O fim é anterior ao início.")
    return OccurrencePeriod(starts_on, ends_on, first_month, last_month)
