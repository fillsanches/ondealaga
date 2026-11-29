export const MAX_MAP_ZOOM = 19;

export function readMapView(value) {
  const parts = value?.split(',');
  if (parts?.length !== 3 || parts.some(part => !/^-?\d+(?:\.\d+)?$/.test(part))) return null;
  const [lat, lng, zoom] = parts.map(Number);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180
    || !Number.isInteger(zoom) || zoom < 0 || zoom > MAX_MAP_ZOOM) return null;
  return { lat, lng, zoom };
}

export function mapLink(href, view) {
  const url = new URL(href);
  url.hash = '';
  if (view) {
    url.searchParams.set('view', [view.lat.toFixed(6), view.lng.toFixed(6), view.zoom].join(','));
  } else {
    url.searchParams.delete('view');
  }
  return url.href;
}
