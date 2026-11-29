import { locale, t } from './i18n.js';
import { periodQuery, readJson } from './query.js';
import { Button, Card } from './ui/primitives.js';

const { createElement: h, useEffect, useState } = globalThis.React;
const counts = new Intl.NumberFormat(locale);
const states = new Map(Object.entries({
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas',
  BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná',
  PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina',
  SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
}));

export function brazilianState(code) {
  const abbreviation = code?.replace(/^BR-/, '');
  return states.has(abbreviation) ? abbreviation : null;
}

export function territoryHref(period, subdivision) {
  const params = periodQuery(period);
  if (subdivision) params.set('uf', subdivision);
  return `/pesquisar?${params}#territorio`;
}

function TerritoryList({ groups, period, subdivision }) {
  if (!groups.length) return h('p', null, t('No published occurrences for this period.'));
  return h('ul', { className: 'territory-results' }, ...groups.map(group => {
    const state = brazilianState(group.subdivision_code);
    const label = group.locality_name ?? states.get(state)
      ?? group.subdivision_code ?? t('State unavailable');
    const href = subdivision
      ? `/municipios/${group.locality_id}?${periodQuery(period)}`
      : state && territoryHref(period, group.subdivision_code);
    return h('li', { key: subdivision ? group.locality_id : group.subdivision_code ?? 'unknown' },
      href ? h('a', { href }, label) : h('span', null, label),
      h('span', { className: 'territory-count' }, counts.format(group.total)),
    );
  }));
}

export function TerritorialSummary({ period, subdivision, filters }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const params = periodQuery(period);
  params.set('country', 'BR');
  if (subdivision) params.set('subdivision', subdivision);
  const query = params.toString();
  const current = result?.query === query && result.retry === retry ? result : null;
  const state = states.get(brazilianState(subdivision));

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
        subdivision && h('a', { className: 'back-link', href: territoryHref(period) },
          t('← All states')),
        h('h2', { id: 'territory-title' }, state
          ? t('Occurrences in {state}', { state })
          : t('Occurrences by state')),
      ),
      filters,
    ),
    h(Card, { className: 'territory-card', 'aria-busy': !current },
      !current && h('p', { role: 'status' }, t('Loading totals…')),
      current?.failure && h('div', { role: 'alert' },
        h('p', null, t('Could not load the territorial totals.')),
        h(Button, { variant: 'outline', onClick: () => setRetry(value => value + 1) },
          t('Try again')),
      ),
      current?.groups && h(TerritoryList, { groups: current.groups, period, subdivision }),
    ),
  );
}
