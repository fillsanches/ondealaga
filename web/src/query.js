import { locale, t, translate } from './i18n.js';
export const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2024, index, 1))),
);

export const coverageLabels = {
  full: t("Complete source coverage"),
  partial: t("Partial source coverage"),
  unknown: t("Unknown coverage"),
};

export function yearOptions(selected, current = new Date().getFullYear()) {
  const years = Array.from({ length: current - 1969 }, (_, index) => current - index);
  if (selected > current) years.unshift(selected);
  if (selected < 1970) years.push(selected);
  return years.map(String);
}

export function readPeriod(search, defaultYear = new Date().getFullYear()) {
  const params = new URLSearchParams(search);
  const year = parseYear(params.get('year')) ?? defaultYear;
  const month = parseMonth(params.get('month'));
  const endYear = parseYear(params.get('end_year'));
  const endMonth = parseMonth(params.get('end_month'));
  return endYear !== null && validRange({ year, month, endYear, endMonth })
    ? { year, month, endYear, endMonth } : { year, month };
}

const parseYear = value => /^[1-9]\d{0,3}$/.test(value ?? '') ? Number(value) : null;
const parseMonth = value => /^(?:[1-9]|1[0-2])$/.test(value ?? '') ? Number(value) : null;

export function validRange({ year, month, endYear, endMonth }) {
  return year * 12 + (month ?? 1) <= endYear * 12 + (endMonth ?? 12);
}

export function periodQuery({ year, month, endYear, endMonth }) {
  const params = new URLSearchParams({ year: String(year) });
  if (month != null) params.set('month', String(month));
  if (endYear != null) {
    params.set('end_year', String(endYear));
    if (endMonth != null) params.set('end_month', String(endMonth));
  }
  return params;
}

export function occurrenceDate({ occurred_year: year, occurred_month: month, occurred_day: day }, language = locale) {
  if (!month) return translate(language, '{year} · unknown month', { year });
  const monthName = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2024, month - 1, 1)));
  const message = day ? '{month} {day}, {year}' : '{month} {year}';
  return translate(language, message, { month: monthName, day, year });
}

export function safeEvidenceUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export async function readJson(url, signal) {
  const response = await fetch(url, { signal });
  if (response.status === 404) throw new Error(t("Municipality not found."));
  if (!response.ok) throw new Error(t("Could not load the data."));
  return response.json();
}
