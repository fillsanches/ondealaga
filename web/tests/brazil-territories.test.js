import assert from 'node:assert/strict';
import test from 'node:test';

import { capitalSearch, capitalSearchHref, states } from '../src/brazil-territories.js';

test('every Brazilian state and the Federal District have a capital search', () => {
  assert.equal(states.size, 27);
  for (const code of states.keys()) {
    assert.ok(capitalSearch(code)?.apiHref, code);
  }
  assert.equal(capitalSearch('XX'), null);
  assert.equal(capitalSearch('DF').label, 'Brasília, Distrito Federal');
});

test('the state link opens its capital search and preserves the selected period', () => {
  const href = capitalSearchHref({ year: 2025, month: 3, endYear: 2026, endMonth: 5 }, 'SP');
  assert.equal(href, '/pesquisar?year=2025&month=3&end_year=2026&end_month=5&capital=SP');

  const capital = capitalSearch('SP');
  assert.equal(capital.label, 'São Paulo, São Paulo');
  assert.equal(capital.apiHref, '/api/localities?name=S%C3%A3o+Paulo&country=BR');

  const locality = { country_code: 'BR', subdivision_code: 'BR-SP', name: 'São Paulo' };
  assert.equal(capital.matches(locality), true);
  assert.equal(capital.matches({ ...locality, subdivision_code: 'SP' }), true);
  assert.equal(capital.matches({ ...locality, subdivision_code: 'RS' }), false);
  assert.equal(capital.matches({ ...locality, country_code: 'PT' }), false);
  assert.equal(capital.matches({ ...locality, name: 'São Paulo do Potengi' }), false);
});
