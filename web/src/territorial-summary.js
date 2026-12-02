import { createElement as h, useEffect, useState } from 'react';
import { Accordion, AccordionItem, InlineLoading } from '@carbon/react';
import { brazilianState, capitalSearchHref, states } from './brazil-territories.js';
import { locale, t } from './i18n.js';
import { periodQuery, readJson } from './query.js';
import { StateMap } from './state-map.js';
import { Alert, Button, Card, Link } from './ui/primitives.js';

const counts = new Intl.NumberFormat(locale);

export function territoryHref(period, subdivision) {
  const params = periodQuery(period);
  if (subdivision) params.set('uf', subdivision);
  return `/pesquisar?${params}#territorio`;
}

function TerritoryList({ groups, period, subdivision }) {
  if (!groups.length) return h('p', null, t('No published occurrences for this period.'));
  return h('ul', { className: 'territory-results' }, ...groups.map(group => {
    const state = brazilianState(group.subdivision_code);
    const label = group.locality_name ?? states.get(state)?.[1]
      ?? group.subdivision_code ?? t('State unavailable');
    const href = subdivision
      ? `/municipios/${group.locality_id}?${periodQuery(period)}`
      : state && territoryHref(period, group.subdivision_code);
    return h('li', { key: subdivision ? group.locality_id : group.subdivision_code ?? 'unknown' },
      href ? h(Link, { href }, label) : h('span', null, label),
      h('span', { className: 'territory-count' }, counts.format(group.total)),
    );
  }));
}

export function stateOverview(period, groups) {
  const grouped = new Map();
  for (const group of groups ?? []) {
    const code = brazilianState(group.subdivision_code);
    if (!code) continue;
    grouped.set(code, (grouped.get(code) ?? 0) + group.total);
  }
  return [...states].map(([code, [id, name]]) => {
    return { id, name, capitalHref: capitalSearchHref(period, code), total: grouped.get(code) ?? 0 };
  });
}

export function TerritorialSummary({ period, subdivision, filters, showMap }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const params = periodQuery(period);
  params.set('country', 'BR');
  if (subdivision) params.set('subdivision', subdivision);
  const query = params.toString();
  const current = result?.query === query && result.retry === retry ? result : null;
  const state = states.get(brazilianState(subdivision))?.[1];
  const overview = showMap && !subdivision ? stateOverview(period, current?.groups) : null;

  useEffect(() => {
    const controller = new AbortController();
    readJson(`/api/occurrence-summary?${query}`, controller.signal)
      .then(groups => {
        if (!controller.signal.aborted) setResult({ query, retry, groups });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ query, retry, failure: true });
      });
    return () => controller.abort();
  }, [query, retry]);

  return h('section', { id: 'territorio', className: 'container territory-summary',
    'aria-labelledby': 'territory-title' },
    h('div', { className: 'territory-heading' },
      h('div', null,
        subdivision && h(Link, { className: 'back-link', href: territoryHref(period) },
          t('← All states')),
        h('h2', { id: 'territory-title' }, state
          ? t('Occurrences in {state}', { state })
          : t('Occurrences by state')),
      ),
      filters,
    ),
    overview && h(StateMap, { boundaries: overview, groups: current?.groups, overviewLabel: t('Map of Brazil by state') }),
    overview && h('p', { className: 'territory-map-description' },
      t('Totals count published occurrences in the selected period. Zero does not indicate source coverage.')),
    h(Card, { className: 'territory-card', 'aria-busy': !current },
      !current && h(InlineLoading, { description: t('Loading totals…') }),
      current?.failure && h(Alert, null, t('Could not load the territorial totals.'),
        h(Button, { variant: 'outline', onClick: () => setRetry(value => value + 1) },
          t('Try again')),
      ),
      current?.groups && h(TerritoryList, { groups: current.groups, period, subdivision }),
      overview && h(Accordion, { className: 'territory-state-directory', size: 'sm' },
        h(AccordionItem, { title: t('Browse all states') },
          h('ul', { className: 'territory-results' }, ...overview.map(territory => (
            h('li', { key: territory.id }, h(Link, { href: territory.capitalHref }, territory.name),
              current?.groups && h('span', { className: 'territory-count' }, counts.format(territory.total)),
            )
          ))),
        ),
      ),
    ),
  );
}
