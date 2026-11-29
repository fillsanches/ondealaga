export const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2024, index, 1))),
);

export const coverageLabels = {
  full: 'Cobertura total das fontes',
  partial: 'Cobertura parcial das fontes',
  unknown: 'Cobertura desconhecida',
};

export function readPeriod(search, defaultYear = new Date().getFullYear()) {
  const params = new URLSearchParams(search);
  const year = params.get('year');
  const month = params.get('month');
  return {
    year: /^[1-9]\d{0,3}$/.test(year ?? '') ? Number(year) : defaultYear,
    month: /^(?:[1-9]|1[0-2])$/.test(month ?? '') ? Number(month) : null,
  };
}

export function periodQuery({ year, month }) {
  const params = new URLSearchParams({ year: String(year) });
  if (month !== null) params.set('month', String(month));
  return params;
}

export function occurrenceDate({ occurred_year: year, occurred_month: month, occurred_day: day }) {
  if (!month) return `${year} · mês desconhecido`;
  if (!day) return `${months[month - 1]} de ${year}`;
  return `${day} de ${months[month - 1]} de ${year}`;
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
  if (response.status === 404) throw new Error('Município não encontrado.');
  if (!response.ok) throw new Error('Não foi possível carregar os dados.');
  return response.json();
}
