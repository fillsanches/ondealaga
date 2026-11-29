import assert from 'node:assert/strict';
import test from 'node:test';

import { demoPage } from '../src/demo.js';
import { occurrenceDate, periodQuery, readPeriod, safeEvidenceUrl } from '../src/query.js';

test('round-trips a municipality period in the URL', () => {
  const period = { year: 2026, month: 3 };
  assert.deepEqual(readPeriod(`?${periodQuery(period)}`), period);
  assert.deepEqual(readPeriod('?year=0000&month=13', 2027), { year: 2027, month: null });
  assert.equal(periodQuery({ year: 2026, month: null }).toString(), 'year=2026');
});

test('formats a date without inventing missing components', () => {
  assert.equal(occurrenceDate({ occurred_year: 2026 }), '2026 · mês desconhecido');
  assert.equal(occurrenceDate({ occurred_year: 2026, occurred_month: 3 }), 'março de 2026');
});

test('only HTTP and HTTPS evidence links can be rendered as links', () => {
  assert.equal(safeEvidenceUrl('javascript:alert(1)'), null);
  assert.equal(safeEvidenceUrl('/test'), null);
  assert.equal(safeEvidenceUrl('https://example.org/test'), 'https://example.org/test');
});

test('the demo keeps covered zero, unknown coverage and records distinct', () => {
  const annual = demoPage({ year: 2026, month: null });
  assert.equal(annual.total, 6);
  assert.equal(annual.coverage, 'partial');
  assert.equal(annual.items.filter(item => item.geometry).length, 5);
  const february = demoPage({ year: 2026, month: 2 });
  const april = demoPage({ year: 2026, month: 4 });
  assert.deepEqual([february.total, february.coverage], [0, 'full']);
  assert.deepEqual([april.total, april.coverage], [0, 'unknown']);
});
