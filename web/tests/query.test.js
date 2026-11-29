import assert from 'node:assert/strict';
import test from 'node:test';

import { demoPage } from '../src/demo.js';
import { resolveLocale, translate } from '../src/i18n.js';
import { occurrenceDate, periodQuery, readPeriod, safeEvidenceUrl, yearOptions } from '../src/query.js';

test('lists recent years first and preserves years outside the default range', () => {
  assert.deepEqual(yearOptions(2026, 2026).slice(0, 8), [
    '2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019',
  ]);
  assert.equal(yearOptions(2026, 2026).at(-1), '1970');
  assert.equal(yearOptions(1890, 2026).at(-1), '1890');
  assert.equal(yearOptions(2030, 2026)[0], '2030');
});

test('round-trips a municipality period in the URL', () => {
  const period = { year: 2026, month: 3 };
  assert.deepEqual(readPeriod(`?${periodQuery(period)}`), period);
  assert.deepEqual(readPeriod('?year=0000&month=13', 2027), { year: 2027, month: null });
  assert.equal(periodQuery({ year: 2026, month: null }).toString(), 'year=2026');
});

test('formats a date without inventing missing components', () => {
  assert.equal(occurrenceDate({ occurred_year: 2026 }), '2026 · unknown month');
  assert.equal(occurrenceDate({ occurred_year: 2026, occurred_month: 3 }, 'pt-BR'), 'março de 2026');
});

test('the deployment locale and explicit language override the English fallback', () => {
  assert.equal(resolveLocale(), 'en');
  assert.equal(resolveLocale(undefined, 'pt-BR'), 'pt-BR');
  assert.equal(resolveLocale('en', 'pt-BR'), 'en');
  assert.equal(resolveLocale('invalid', 'pt-BR'), 'pt-BR');
  assert.equal(translate('pt-BR', 'Year {year}', { year: 2026 }), 'Ano de 2026');
  assert.equal(translate('en', 'Year {year}', { year: 2026 }), 'Year 2026');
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
test('round-trips an inclusive period and ignores reversed ranges', () => {
  const range = { year: 2025, month: 11, endYear: 2026, endMonth: 3 };
  assert.deepEqual(readPeriod(periodQuery(range)), range);
  assert.deepEqual(
    readPeriod('?year=2026&month=4&end_year=2026&end_month=3'),
    { year: 2026, month: 4 },
  );
  assert.equal(demoPage(range).coverage, 'partial');
  assert.equal(demoPage(range).total, 6);
});
