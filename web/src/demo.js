export const demoLocality = { name: 'São Paulo', subdivision_code: 'SP', country_code: 'BR' };

const sample = [
  ['Centro', 12, [-46.636, -23.550]],
  ['Barra Funda', 16, [-46.663, -23.528]],
  ['Vila Mariana', 20, [-46.639, -23.588]],
  ['Mooca', 22, [-46.602, -23.553]],
  ['Pinheiros', 26, [-46.692, -23.567]],
  ['Santana', null, null],
];

export function demoPage({ year, month }) {
  const items = year === 2026 && (month === null || month === 3)
    ? sample.map(([location_label, occurred_day, point], index) => ({
        id: index + 1,
        event_type: 'flood',
        occurred_year: year,
        occurred_month: 3,
        occurred_day,
        geometry: point ? { type: 'Point', coordinates: point } : null,
        location_label,
        location_precision: point ? 'approximate' : null,
        evidence: [],
      }))
    : [];
  const coverage = year !== 2026 || (month !== null && ![2, 3].includes(month))
    ? 'unknown'
    : month === null ? 'partial' : 'full';
  return { locality: demoLocality, coverage, items, total: items.length, next_after_id: null };
}
