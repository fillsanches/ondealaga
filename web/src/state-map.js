import { createElement as h, useEffect, useRef, useState } from 'react';
import { MapZoom } from './ui/map-actions.js';
import { Link } from './ui/primitives.js';
import { locale, t } from './i18n.js';
import { southAmericanContext } from './map-geography.js';

const meshUrl = 'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=UF&qualidade=minima&formato=application%2Fvnd.geo%2Bjson';
const countFormat = new Intl.NumberFormat(locale);
const brazilBounds = [[-34, -74], [6, -28]];
const initialZoomIncrease = Math.log2(1.1);

export function StateMap({ groups, boundaries, overviewLabel }) {
  const container = useRef(null);
  const layer = useRef(null);
  const mapRef = useRef(null);
  const [shapes, setShapes] = useState(null);
  const [meshFailed, setMeshFailed] = useState(false);

  useEffect(() => {
    const leaflet = globalThis.L;
    if (!leaflet) {
      setMeshFailed(true);
      return;
    }
    const controller = new AbortController();
    const map = leaflet.map(container.current, {
      attributionControl: false, scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.01,
    });
    mapRef.current = map;
    map.fitBounds(brazilBounds, { padding: [14, 14] });
    map.setZoom(map.getZoom() + initialZoomIncrease, { animate: false });
    leaflet.geoJSON(southAmericanContext(), {
      interactive: false,
      style: { color: '#c9d0d0', weight: 1, fillColor: '#e4e8e8', fillOpacity: 1 },
    }).addTo(map);
    layer.current = leaflet.geoJSON().addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);

    fetch(meshUrl, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load boundaries');
        return response.json();
      })
      .then(data => {
        if (controller.signal.aborted) return;
        const codes = new Set(data.features.map(feature => String(feature.properties.codarea)));
        if (data.type !== 'FeatureCollection' || codes.size !== 27 ||
          data.features.some(feature => !['Polygon', 'MultiPolygon'].includes(feature.geometry?.type))) {
          throw new Error('Incomplete state boundaries');
        }
        setShapes(data);
      })
      .catch(() => { if (!controller.signal.aborted) setMeshFailed(true); });
    return () => {
      controller.abort();
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layer.current = null;
    };
  }, []);

  useEffect(() => {
    if (!shapes || !layer.current) return;
    const territories = new Map(boundaries.map(state => [String(state.id), state]));
    layer.current.clearLayers();
    layer.current.options.onEachFeature = (feature, polygon) => {
      const state = territories.get(String(feature.properties.codarea));
      if (!state) return;
      const label = document.createElement('span');
      label.textContent = groups ? `${state.name} · ${countFormat.format(state.total)}` : state.name;
      polygon.setStyle({
        color: '#527d85', weight: 1.2,
        fillColor: state.total ? '#08766a' : '#d8e5e5',
        fillOpacity: state.total ? 0.88 : 0.7,
        className: 'state-boundary',
      });
      if (state.total) {
        const count = document.createElement('span');
        count.textContent = countFormat.format(state.total);
        count.title = label.textContent;
        polygon.bindTooltip(count, { permanent: true, direction: 'center', className: 'state-map-count' });
      } else {
        polygon.bindTooltip(label, { sticky: true });
      }
      polygon.on('click', () => location.assign(state.capitalHref));
    };
    layer.current.addData(shapes);
  }, [boundaries, groups, shapes]);

  return h('div', { className: 'state-map' },
    h('div', { ref: container, className: 'state-map-canvas', role: 'region', 'aria-label': overviewLabel }),
    globalThis.L && h(MapZoom, { map: mapRef }),
    !shapes && h('p', { className: 'state-map-note', role: 'status' }, meshFailed
      ? t('Map boundaries unavailable. Use the list below.')
      : t('Loading state boundaries…')),
    shapes && h(Link, { className: 'state-map-credit', href: 'https://servicodados.ibge.gov.br/api/docs/malhas?versao=3' },
      t('State boundaries: IBGE')),
  );
}
