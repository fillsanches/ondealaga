import assert from 'node:assert/strict';
import test from 'node:test';

import { brazilMaskRings, countryAt, mapProposalLink } from '../src/map-geography.js';

test('country lookup wraps longitude and asks for the clicked territory', t => {
  const previous = globalThis.countryCoder;
  t.after(() => { globalThis.countryCoder = previous; });
  globalThis.countryCoder = {
    iso1A2Code(point, options) {
      assert.deepEqual(point, [-46, -23]);
      assert.equal(options.level, 'territory');
      return 'BR';
    },
  };
  assert.equal(countryAt({ lat: -23, lng: 314 }), 'BR');
});

test('new map proposals prefill the country only when identified', () => {
  assert.equal(mapProposalLink('AR'), '/sobre?assunto=novo-mapa&pais=AR');
  assert.equal(mapProposalLink(undefined), '/sobre?assunto=novo-mapa');
});

test('the coverage mask projects each island as a separate hole', () => {
  const mainland = [[-70, -10], [-50, -10], [-70, -10]];
  const island = [[-31, -4], [-30, -4], [-31, -4]];
  const coordinates = [[mainland], [island]];
  const rings = brazilMaskRings({ type: 'MultiPolygon', coordinates });
  assert.ok(rings.some(ring => ring[0][0] === -10 && ring[0][1] === -70));
  assert.ok(rings.some(ring => ring[0][0] === -4 && ring[0][1] === -31));
  assert.ok(rings.some(ring => ring[0][0] === -4 && ring[0][1] === 329));
});
