const { createElement: h, useEffect, useRef, useState } = globalThis.React;
const L = globalThis.L;
const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function OccurrenceMap({ items, selected, onSelect }) {
  const container = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const plotted = items.filter(item => item.geometry).length;

  useEffect(() => {
    if (!L) return;
    const instance = L.map(container.current, { scrollWheelZoom: false });
    instance.setView([-14, -52], 4);
    map.current = instance;
    const template = document.querySelector('meta[name="map-tiles"]')?.content;
    if (template) {
      L.tileLayer(template, { attribution, maxZoom: 19 })
        .on('tileerror', () => setTilesFailed(true))
        .on('tileload', () => setTilesFailed(false))
        .addTo(instance);
    }
    layer.current = L.layerGroup().addTo(instance);
    return () => instance.remove();
  }, []);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    const features = items.filter(item => item.geometry).map(item => ({
      type: 'Feature', geometry: item.geometry, properties: { id: item.id },
    }));
    const geo = L.geoJSON(features, {
      style: { color: '#167369', weight: 3, fillOpacity: 0.25 },
      pointToLayer: (_feature, point) => L.circleMarker(point, {
        radius: 8, color: '#ffffff', weight: 2, fillColor: '#08766a', fillOpacity: 1,
      }),
      onEachFeature: (feature, marker) => marker.on('click', () => onSelect(feature.properties.id)),
    }).addTo(layer.current);
    if (features.length) map.current.fitBounds(geo.getBounds(), { padding: [40, 40], maxZoom: 14 });
    else map.current.setView([-14, -52], 4);
  }, [items, onSelect]);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.eachLayer(geo => geo.eachLayer(marker => {
      const active = marker.feature.properties.id === selected;
      marker.setStyle({ fillColor: active ? '#ffad62' : '#08766a' });
      if (active) {
        marker.bringToFront();
        const center = marker.getLatLng ? marker.getLatLng() : marker.getBounds().getCenter();
        map.current.panTo(center);
      }
    }));
  }, [items, selected]);

  return h('section', { className: 'map-card', 'aria-label': 'Mapa de ocorrências' },
    h('div', { className: 'map-shell' },
      h('div', { className: 'map', ref: container, 'aria-label': 'Mapa interativo' }),
      (!L || tilesFailed) && h('p', { className: 'map-notice' }, 'Mapa base indisponível. Consulte a lista.'),
    ),
    h('div', { className: 'map-footer' },
      h('span', null, h('i', { className: 'map-key', 'aria-hidden': true }), 'Ocorrência localizada'),
      h('span', null, `${plotted} de ${items.length} registros no mapa`),
    ),
  );
}
