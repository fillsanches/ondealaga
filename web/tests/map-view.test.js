import assert from 'node:assert/strict';
import test from 'node:test';

import { mapLink, readMapView } from '../src/map-view.js';

test('a shared view preserves the map center, zoom, and occurrence filters', () => {
  const original = 'https://example.org/municipios/1?year=2026&month=3&place=Centro';
  const view = { lat: -23.55, lng: -46.6333, zoom: 14 };
  const shared = new URL(mapLink(original, view));

  assert.deepEqual(readMapView(shared.searchParams.get('view')), view);
  assert.equal(mapLink(shared.href), original);
});

test('invalid view parameters fall back to the default map framing', () => {
  for (const value of [null, '0,0', ',0,12', '91,0,10', '0,181,10', '0,0,20', '0,0,1.5']) {
    assert.equal(readMapView(value), null);
  }
});
