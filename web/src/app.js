import { demoLocality, demoPage } from './demo.js';
import { OccurrenceMap } from './map.js';
import { coverageLabels, months, occurrenceDate, periodQuery, readJson, readPeriod, safeEvidenceUrl } from './query.js';

const { createElement: h, useCallback, useEffect, useRef, useState } = globalThis.React;
const path = location.pathname;
const demo = path === '/demo';
const localityId = path.match(/^\/municipios\/(\d+)$/)?.[1];
const typeLabels = { flood: 'Alagamento', flooding: 'Alagamento', inundation: 'Inundação', flash_flood: 'Enxurrada' };
const localityTitle = locality => [locality.name, locality.subdivision_code].filter(Boolean).join(', ');

function LocalitySearch({ period }) {
  const [term, setTerm] = useState('');
  const [result, setResult] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function search(event) {
    event.preventDefault();
    const name = term.trim();
    if (name.length < 2) {
      request.current?.abort();
      setResult({ message: 'Digite pelo menos dois caracteres.' });
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResult({ message: 'Buscando municípios…' });
    try {
      const cities = await readJson(`/localities?${new URLSearchParams({ name })}`, controller.signal);
      if (!controller.signal.aborted) setResult({ cities });
    } catch (error) {
      if (!controller.signal.aborted) setResult({ message: error.message });
    }
  }

  return h('div', { className: 'city-search' },
    h('form', { onSubmit: search, role: 'search' },
      h('label', { htmlFor: 'city' }, 'Buscar município'),
      h('div', { className: 'input-row' },
        h('input', { id: 'city', type: 'search', value: term, placeholder: 'Ex.: São Paulo', maxLength: 100,
          onChange: event => setTerm(event.target.value) }),
        h('button', { type: 'submit' }, 'Buscar'),
      ),
    ),
    result?.message && h('p', { className: 'search-message', role: 'status' }, result.message),
    result?.cities && (result.cities.length
      ? h('ul', { className: 'search-results', 'aria-label': 'Municípios encontrados' },
          ...result.cities.map(city => h('li', { key: city.id },
            h('a', { href: `/municipios/${city.id}?${periodQuery(period)}` }, `${localityTitle(city)} · ${city.country_code}`),
          )))
      : h('p', { className: 'search-message', role: 'status' }, 'Nenhum município cadastrado corresponde à busca.')),
  );
}

function PeriodForm({ period, updatePeriod }) {
  function onSubmit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    updatePeriod({ year: Number(values.get('year')), month: Number(values.get('month')) || null });
  }

  return h('form', { className: 'period-form', onSubmit },
    h('div', null,
      h('label', { htmlFor: 'year' }, 'Ano'),
      h('input', { id: 'year', name: 'year', type: 'number', min: 1, max: 9999, required: true, defaultValue: period.year }),
    ),
    h('div', null,
      h('label', { htmlFor: 'month' }, 'Mês'),
      h('select', { id: 'month', name: 'month', defaultValue: period.month ?? '' },
        h('option', { value: '' }, 'Ano inteiro'),
        ...months.map((month, index) => h('option', { value: index + 1, key: month }, month)),
      ),
    ),
    h('button', { type: 'submit' }, 'Aplicar filtro'),
  );
}

function OccurrenceList({ items, selected, onSelect }) {
  return h('ul', { className: 'occurrences' }, ...items.map(item => {
    const title = item.location_label || typeLabels[item.event_type] || item.event_type;
    return h('li', { key: item.id, className: selected === item.id ? 'occurrence active' : 'occurrence' },
      h('details', { open: selected === item.id },
        h('summary', { onClick: event => {
          event.preventDefault();
          onSelect(selected === item.id ? null : item.id);
        } },
          h('span', { className: 'occurrence-title' }, title),
          h('span', { className: 'occurrence-date' }, occurrenceDate(item)),
        ),
        h('div', { className: 'evidence' },
          h('p', null, !item.geometry ? 'Localização no mapa indisponível' :
            item.location_precision === 'approximate' ? 'Localização aproximada' : 'Localização registrada'),
          item.evidence.length ? h('ul', null, ...item.evidence.map((source, index) => {
            const href = safeEvidenceUrl(source.original_url);
            return h('li', { key: index }, href
              ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, source.source)
              : source.source);
          })) : h('p', null, 'Sem links de evidência.'),
        ),
      ),
    );
  }));
}

function CityPage({ period, updatePeriod }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState(null);
  const request = useRef(null);
  const onSelect = useCallback(id => setSelected(id), []);
  const params = periodQuery(period).toString();

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setLoadingMore(false);
    setSelected(null);
    if (demo) {
      setData(demoPage(period));
      return () => controller.abort();
    }
    setData(null);
    readJson(`/localities/${localityId}/occurrences?${params}`, controller.signal)
      .then(page => { if (!controller.signal.aborted) setData(page); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [params, retry]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || loadingMore || data.next_after_id === null) return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await readJson(`/localities/${localityId}/occurrences?${params}&after_id=${data.next_after_id}`, controller.signal);
      if (!controller.signal.aborted) setData({ ...page, items: [...data.items, ...page.items] });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  const locality = data?.locality || (demo ? demoLocality : null);
  useEffect(() => {
    document.title = locality ? `Onde alaga em ${locality.name} | Onde Alaga` : 'Onde Alaga | Histórico de alagamentos';
  }, [locality]);

  return h(React.Fragment, null,
    h('div', { className: 'page-intro' },
      h('div', null,
        h('a', { href: `/?${params}`, className: 'back-link' }, '← Buscar outra cidade'),
        h('h1', null, locality ? localityTitle(locality) : 'Histórico do município'),
        demo && h('p', { className: 'demo-note' }, 'Demonstração com dados fictícios'),
      ),
      h(PeriodForm, { key: params, period, updatePeriod }),
    ),
    !data && !error && h('p', { role: 'status' }, 'Carregando ocorrências…'),
    error && h('div', { className: 'error', role: 'alert' },
      error, ' ', !data && h('button', { onClick: () => setRetry(value => value + 1) }, 'Tentar novamente'),
    ),
    data && h('div', { className: 'dashboard' },
      h('aside', { className: 'records-card', 'aria-label': 'Ocorrências registradas' },
        h('div', { className: 'records-summary' },
          h('p', { className: `coverage ${data.coverage}` }, coverageLabels[data.coverage]),
          h('div', { className: 'total', role: 'status' },
            h('strong', null, new Intl.NumberFormat('pt-BR').format(data.total)),
            h('span', null, data.total === 1 ? 'ocorrência registrada' : 'ocorrências registradas'),
          ),
          h('p', { className: 'period-label' }, period.month ? `${months[period.month - 1]} de ${period.year}` : `Ano de ${period.year}`),
        ),
        data.items.length
          ? h(OccurrenceList, { items: data.items, selected, onSelect })
          : h('p', { className: 'empty' }, data.coverage === 'unknown'
              ? 'Não há registros nem cobertura conhecida neste período.'
              : 'Nenhuma ocorrência encontrada nas fontes consultadas para este período.'),
        data.next_after_id !== null && h('button', { className: 'more', onClick: loadMore, disabled: loadingMore },
          loadingMore ? 'Carregando…' : 'Carregar mais ocorrências'),
      ),
      h(OccurrenceMap, { items: data.items, selected, onSelect }),
    ),
  );
}

function App() {
  const defaultYear = demo ? 2026 : new Date().getFullYear();
  const [period, setPeriod] = useState(() => readPeriod(location.search, defaultYear));
  useEffect(() => {
    const onLocation = () => setPeriod(readPeriod(location.search, defaultYear));
    addEventListener('popstate', onLocation);
    return () => removeEventListener('popstate', onLocation);
  }, [defaultYear]);

  function updatePeriod(next) {
    const query = `?${periodQuery(next)}`;
    if (location.search !== query) history.pushState(null, '', query);
    setPeriod(next);
  }

  if (demo || localityId) return h(CityPage, { period, updatePeriod });
  return h('section', { className: 'home' },
    h('h1', null, 'Onde já alagou?'),
    h('p', { className: 'home-summary' }, 'Consulte o histórico por município e período. Confira as evidências e a cobertura das fontes.'),
    h(LocalitySearch, { period }),
    h('a', { className: 'back-link', href: '/demo' }, 'Explorar o mapa de demonstração →'),
  );
}

globalThis.ReactDOM.createRoot(document.getElementById('app')).render(h(App));
