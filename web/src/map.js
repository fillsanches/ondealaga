import { createElement as h, useEffect, useId, useRef, useState } from 'react';
import { Checkbox } from '@carbon/react';
import { locale, t } from './i18n.js';
import { brazilMaskRings, countryAt } from './map-geography.js';
import { MAX_MAP_ZOOM, readMapView } from './map-view.js';
import { usePreference } from './preferences.js';
import { MapAction, MapActions, MapZoom } from './ui/map-actions.js';
import { MapContext } from './ui/map-context.js';

const L = globalThis.L;
const attribution = `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · ${t('Standard map')}`;
const simpleAttribution = attribution.replace(t('Standard map'), t('Simplified map'))
  + ' · &copy; <a href="https://stadiamaps.com/attribution/">Stadia Maps</a>'
  + ' · &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a>';
const markerColors = { system: '#08766a', community: '#2455a4' };
const publicationDate = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });

export function OccurrenceMap({ items, loading, selected, onSelect, expanded, toggleExpanded, view, latestPublishedAt, total, reportHref }) {
  const container = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const mask = useRef(null);
  const layersPanelId = useId();
  const appliedView = useRef(null);
  const framed = useRef(false);
  const [context, setContext] = useState(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [simpleFailed, setSimpleFailed] = useState(false);
  const [simpleMap, setSimpleMap] = usePreference('mapSimple', false);
  const simpleTemplate = document.querySelector('meta[name="map-tiles-simple"]')?.content;
  const [layersOpen, setLayersOpen] = useState(false);
  const [showSystem, setShowSystem] = usePreference('mapShowSystem', true);
  const [showCommunity, setShowCommunity] = usePreference('mapShowCommunity', true);
  const [showCoverage, setShowCoverage] = usePreference('mapShowCoverage', true);
  const visibleItems = items?.filter(item => item.geometry
    && (item.origin === 'community' ? showCommunity : showSystem));

  useEffect(() => {
    if (!L) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: true, zoomControl: false, maxZoom: MAX_MAP_ZOOM, worldCopyJump: true,
    });
    instance.setView([-14, -52], 4);
    instance.attributionControl.setPrefix(false);
    map.current = instance;
    const rings = brazilMaskRings(globalThis.countryCoder?.feature('BR')?.geometry);
    if (rings.length) {
      const pane = instance.createPane('coverageMask');
      pane.classList.add('map-coverage-mask');
      mask.current = L.polygon(rings, {
        pane: 'coverageMask', interactive: false, stroke: false,
        fillColor: '#888', fillOpacity: 1, fillRule: 'evenodd',
      }).addTo(instance);
    }
    instance.on('click movestart zoomstart resize', () => setContext(null));
    layer.current = L.layerGroup().addTo(instance);
    const resize = new ResizeObserver(() => instance.invalidateSize({ animate: false }));
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const simplified = simpleMap && simpleTemplate && !simpleFailed;
    const template = simplified ? simpleTemplate : document.querySelector('meta[name="map-tiles"]')?.content;
    if (!template) return;
    setTilesFailed(false);
    const tiles = L.tileLayer(template, {
      attribution: simplified ? simpleAttribution : attribution,
      maxZoom: MAX_MAP_ZOOM, maxNativeZoom: simplified ? 20 : 19,
    })
      .on('tileerror', () => simplified ? setSimpleFailed(true) : setTilesFailed(true))
      .on('tileload', () => setTilesFailed(false))
      .addTo(instance);
    return () => { tiles.off(); tiles.remove(); };
  }, [simpleMap, simpleFailed, simpleTemplate]);

  useEffect(() => {
    if (!mask.current) return;
    if (showCoverage) map.current.addLayer(mask.current);
    else map.current.removeLayer(mask.current);
  }, [showCoverage]);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    const features = (visibleItems ?? []).map(item => ({
      type: 'Feature', geometry: item.geometry, properties: {
        id: item.id, origin: item.origin === 'community' ? 'community' : 'system',
      },
    }));
    const geo = L.geoJSON(features, {
      style: feature => ({ color: markerColors[feature.properties.origin], weight: 3, fillOpacity: 0.25 }),
      pointToLayer: (feature, point) => L.circleMarker(point, {
        radius: 8, color: '#ffffff', weight: 2, fillColor: markerColors[feature.properties.origin], fillOpacity: 1,
      }),
      onEachFeature: (feature, marker) => marker.on('click', () => onSelect(feature.properties.id)),
    }).addTo(layer.current);
    const camera = readMapView(view);
    if (camera) {
      if (view !== appliedView.current) map.current.setView([camera.lat, camera.lng], camera.zoom);
    } else if (!framed.current && features.length) {
      map.current.fitBounds(geo.getBounds(), { padding: [40, 40], maxZoom: 14 });
    }
    if (items) framed.current = true;
    appliedView.current = view;
  }, [items, onSelect, view, showSystem, showCommunity]);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.eachLayer(geo => geo.eachLayer(marker => {
      const active = marker.feature.properties.id === selected;
      marker.setStyle({ fillColor: active ? '#ffad62' : markerColors[marker.feature.properties.origin], weight: active ? 4 : 2 });
      marker.setRadius?.(active ? 11 : 8);
      if (active) {
        marker.bringToFront();
        const center = marker.getLatLng ? marker.getLatLng() : marker.getBounds().getCenter();
        map.current.panTo(center);
      }
    }));
  }, [items, selected, view, showSystem, showCommunity]);

  function getView() {
    if (!map.current) return null;
    const { lat, lng } = map.current.getCenter().wrap();
    return { lat, lng, zoom: map.current.getZoom() };
  }

  function showContext(position) {
    const point = map.current.containerPointToLatLng(position).wrap();
    setContext({ position, point, country: countryAt(point) });
  }

  function openMouseContext(event) {
    event.preventDefault();
    if (map.current) showContext(map.current.mouseEventToContainerPoint(event.nativeEvent));
  }

  function openKeyboardContext(event) {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    if (map.current) showContext(map.current.getSize().divideBy(2));
  }

  function dismissContext() {
    setContext(null);
    container.current.focus({ preventScroll: true });
  }

  return h('section', { className: 'map-card', 'aria-label': t("Occurrence map") },
    h('div', { className: 'map-shell' },
      h('div', { className: 'map', ref: container, 'aria-label': t("Interactive map"),
        onContextMenu: openMouseContext, onKeyDown: openKeyboardContext }),
      L && h(MapZoom, { map }),
      h(MapAction, {
        icon: expanded ? 'fullscreen-exit' : 'arrows-fullscreen',
        label: expanded ? t("Restore map width") : t("Expand the map"),
        'aria-controls': 'map-records', 'aria-expanded': !expanded,
        'data-map-expand': true, onClick: toggleExpanded,
      }),
      h('div', { className: 'map-layer-control' },
        h(MapAction, {
          icon: 'layers', label: t("Map layers"),
          'aria-controls': layersPanelId, 'aria-expanded': layersOpen,
          onClick: () => setLayersOpen(value => !value),
        }),
        h('fieldset', { className: 'map-layers', id: layersPanelId, hidden: !layersOpen },
          h('legend', null, t("Layers")),
          simpleTemplate && h(Checkbox, { id: 'layer-simple', labelText: t('Simplified map'),
            checked: simpleMap, onChange: (_, { checked }) => { setSimpleFailed(false); setSimpleMap(checked); } }),
          h(Checkbox, { id: 'layer-system', labelText: t('System records'),
            checked: showSystem, onChange: (_, { checked }) => setShowSystem(checked) }),
          h(Checkbox, { id: 'layer-community', labelText: t('Community reports'),
            checked: showCommunity, onChange: (_, { checked }) => setShowCommunity(checked) }),
          h(Checkbox, { id: 'layer-coverage', labelText: t('Brazil coverage boundary'),
            checked: showCoverage, disabled: !mask.current,
            onChange: (_, { checked }) => setShowCoverage(checked) }),
        ),
      ),
      (!L || tilesFailed || (simpleMap && simpleFailed)) && h('p', { className: 'map-notice', role: 'status' },
        t(!L || tilesFailed ? "Base map unavailable. See the list."
          : "Simplified base map unavailable. Showing the standard map.")),
      h(MapActions, { getView, reportHref }),
      context && h(MapContext, { key: `${context.position.x},${context.position.y}`, context,
        center: point => { dismissContext(); map.current.panTo(point); }, dismiss: dismissContext }),
    ),
    h('div', { className: 'map-footer' },
      h('div', { className: 'map-legend' },
        showSystem && h('span', null, h('i', { className: 'map-key', 'aria-hidden': true }), t("System")),
        showCommunity && h('span', null, h('i', { className: 'map-key community', 'aria-hidden': true }), t("Community")),
        showCoverage && mask.current && h('span', null, t("Gray indicates an area outside Brazilian coverage")),
      ),
      h('div', { className: 'map-summary' },
        h('span', null, items ? t('{visible} of {total} records on the map', { visible: visibleItems.length, total: total ?? items.length })
          : loading ? t("Updating occurrences") : t("Occurrences unavailable")),
        items && h('span', null, t("Latest entry: "), latestPublishedAt
          ? h('time', { dateTime: latestPublishedAt }, publicationDate.format(new Date(latestPublishedAt)))
          : t("no recorded date")),
      ),
    ),
  );
}
