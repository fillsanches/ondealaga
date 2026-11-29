import { locale } from './i18n.js';

const regionNames = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });

const southAmericanTerritories = ['AR', 'BO', 'CL', 'CO', 'EC', 'FK', 'GF', 'GY', 'PE', 'PY', 'SR', 'UY', 'VE'];

export function southAmericanContext() {
  return southAmericanTerritories.map(code => globalThis.countryCoder?.feature(code)).filter(Boolean);
}

export function countryAt({ lat, lng }) {
  const longitude = ((lng + 180) % 360 + 360) % 360 - 180;
  return globalThis.countryCoder?.iso1A2Code([longitude, lat], { level: 'territory' });
}

export function countryName(code) {
  return /^[A-Z]{2}$/.test(code ?? '') ? regionNames.of(code) : undefined;
}

export function mapProposalLink(code) {
  const query = new URLSearchParams({ assunto: 'novo-mapa' });
  if (countryName(code)) query.set('pais', code);
  return `/sobre?${query}`;
}

export function brazilMaskRings(geometry) {
  if (!['Polygon', 'MultiPolygon'].includes(geometry?.type)) return [];
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const edge = 1260;
  const shell = [[86, -edge], [86, edge], [-86, edge], [-86, -edge]];
  const rings = [-1080, -720, -360, 0, 360, 720, 1080].flatMap(offset =>
    polygons.flatMap(polygon => polygon.map(ring =>
      ring.map(([lng, lat]) => [lat, lng + offset]))));
  return [shell, ...rings];
}
