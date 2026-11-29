export const demoLocality = { name: 'São Paulo', subdivision_code: 'SP', country_code: 'BR' };

const sample = [
  ['Centro', 12, [-46.636, -23.550]],
  ['Barra Funda', 16, [-46.663, -23.528]],
  ['Vila Mariana', 20, [-46.639, -23.588]],
  ['Mooca', 22, [-46.602, -23.553]],
  ['Pinheiros', 26, [-46.692, -23.567]],
  ['Santana', null, null],
];

export function demoPage({ year, month, endYear, endMonth }) {
  const first = year * 12 + (month ?? 1);
  const last = (endYear ?? year) * 12 + (endYear == null ? month ?? 12 : endMonth ?? 12);
  const february = 2026 * 12 + 2;
  const march = february + 1;
  const items = first <= march && last >= march
    ? sample.map(([location_label, occurred_day, point], index) => ({
        id: index + 1,
        event_type: 'flood',
        origin: index % 2 ? 'community' : 'system',
        occurred_year: 2026,
        occurred_month: 3,
        occurred_day,
        geometry: point ? { type: 'Point', coordinates: point } : null,
        location_label,
        location_precision: point ? 'approximate' : null,
        evidence: [],
      }))
    : [];
  const coverage = last < february || first > march
    ? 'unknown' : first >= february && last <= march ? 'full' : 'partial';
  return {
    locality: demoLocality, coverage, items, total: items.length, next_after_id: null,
    latest_published_at: items.length ? '2026-03-31T12:00:00Z' : null,
  };
}
