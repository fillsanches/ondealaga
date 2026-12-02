import React, { createElement as h, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Accordion, AccordionItem, SelectItem } from '@carbon/react';
import { Icon } from './ui/icons.js';
import { brazilianState, capitalSearch } from './brazil-territories.js';
import { locale, t } from './i18n.js';
import { demoLocality, demoPage } from './demo.js';
import { HomeBackground } from './home-background.js';
import { OccurrenceMap } from './map.js';
import { usePreference } from './preferences.js';
import { coverageLabels, months, occurrenceDate, periodQuery, readJson, readPeriod, safeEvidenceUrl, validRange, yearOptions } from './query.js';
import { getPageTitle, NewsStrip, SiteFooter, SiteHeader, SitePage } from './site-sections.js';
import { TerritorialSummary, territoryHref } from './territorial-summary.js';
import { Combobox } from './ui/combobox.js';
import { AdSlot, Alert, Badge, Button, Card, Input, Link, NativeSelect } from './ui/primitives.js';

const path = location.pathname;
const pageTitle = getPageTitle(path);
const demo = path === '/demo';
const localityId = path.match(/^\/municipios\/(\d+)$/)?.[1];
const typeLabels = { flood: t("Flood"), flooding: t("Flood"), inundation: t("Inundation"), flash_flood: t("Flash flood") };
const localityTitle = locality => [locality.name, locality.subdivision_code].filter(Boolean).join(', ');

function LocalitySearch({ period, capitalCode }) {
  const capital = capitalSearch(capitalCode);
  const [term, setTerm] = useState(capital?.label ?? '');
  const [result, setResult] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  const runSearch = useCallback(async name => {
    const selectedCapital = capitalSearch(capitalCode);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResult({ message: t("Searching for places…") });
    try {
      const isCapital = selectedCapital && name === selectedCapital.label;
      const places = await readJson(isCapital ? selectedCapital.apiHref
        : `/api/places?${new URLSearchParams({ q: name })}`, controller.signal);
      if (!controller.signal.aborted) {
        setResult({ places: isCapital ? places.filter(selectedCapital.matches) : places });
      }
    } catch (error) {
      if (!controller.signal.aborted) setResult({ message: error.message });
    }
  }, [capitalCode]);

  const capitalLabel = capital?.label;
  useEffect(() => {
    if (capitalLabel) runSearch(capitalLabel);
  }, [capitalLabel, runSearch]);

  function search(event) {
    event.preventDefault();
    const name = term.trim();
    if (name.length >= 2) {
      runSearch(name);
      return;
    }
    request.current?.abort();
    setResult({ message: name
      ? t('Enter at least two characters.')
      : t('Enter a street, neighborhood, or city.'), invalid: true });
    event.currentTarget.elements.city.focus();
  }

  return h(Card, { className: 'city-search' },
    h('form', { onSubmit: search, role: 'search' },
      h('label', { htmlFor: 'city' }, t("Search by street, neighborhood, or city")),
      h('div', { className: 'input-row' },
        h('div', { className: 'city-search-field' },
          h(Icon, { name: 'water', className: 'city-search-waves' }),
          h(Input, { id: 'city', name: 'city', labelText: t('Search by street, neighborhood, or city'), type: 'search', value: term, placeholder: t('E.g. Avenida das Nações Unidas, Pinheiros, São Paulo'), maxLength: 100,
            'aria-invalid': result?.invalid || undefined,
            'aria-describedby': result?.message ? 'city-search-message' : undefined,
            onChange: event => { setTerm(event.target.value); if (result?.invalid) setResult(null); } }),
        ),
        h(Button, { type: 'submit' }, t("Search")),
      ),
    ),
    result?.message && h('p', { id: 'city-search-message', className: 'search-message',
      role: result.invalid ? 'alert' : 'status' }, result.message),
    result?.places && (result.places.length
      ? h('ul', { className: 'search-results', 'aria-label': t("Places found") },
          ...result.places.map(place => {
            const params = periodQuery(period);
            if (place.location_label) params.set('place', place.location_label);
            return h('li', { key: `${place.id}:${place.location_label ?? ''}` },
              h(Link, { href: `/municipios/${place.id}?${params}` },
                [place.location_label, localityTitle(place), place.country_code].filter(Boolean).join(' · ')),
            );
          }))
      : h('p', { className: 'search-message search-empty', role: 'status' },
          h(Icon, { name: 'info-circle', className: 'search-empty-icon' }),
          t("No registered data matches your search."))),
  );
}

function PeriodFields({ suffix, period, range = false }) {
  const year = suffix ? period.endYear ?? period.year : period.year;
  const month = suffix ? period.endMonth : period.month;
  return h('div', { className: 'period-fields' },
    h('div', { className: 'period-field period-year' },
      h('label', { id: `year${suffix}-label`, htmlFor: `year${suffix}` },
        t(suffix ? 'End year' : range ? 'Start year' : 'Year')),
      h(Combobox, {
        id: 'year' + suffix, name: 'year' + suffix,
        defaultValue: String(year), options: yearOptions(year),
        'aria-labelledby': `year${suffix}-label`,
      }),
    ),
    h('div', { className: 'period-field period-month' },
      h('label', { htmlFor: `month${suffix}` }, t(suffix ? 'End month' : range ? 'Start month' : 'Month')),
      h(NativeSelect, { id: 'month' + suffix, name: 'month' + suffix, defaultValue: month ?? '',
        labelText: t(suffix ? 'End month' : range ? 'Start month' : 'Month') },
        h(SelectItem, { value: '', text: t(suffix ? 'Through December' : range ? 'From January' : 'Whole year') }),
        ...months.map((name, index) => h(SelectItem, { value: index + 1, key: name, text: name })),
      ),
    ),
  );
}

function PeriodForm({ period, updatePeriod, defaultYear }) {
  const [range, setRange] = useState(period.endYear != null);
  const [error, setError] = useState('');
  const active = period.year !== defaultYear || period.month != null || period.endYear != null;
  const icon = symbol => h('span', { 'aria-hidden': true }, symbol, ' ');

  function onSubmit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const years = range ? [values.get('year'), values.get('year-end')] : [values.get('year')];
    if (!years.every(year => /^[1-9][0-9]{0,3}$/.test(year))) {
      setError(t('Enter a year from 1 to 9999.'));
      return;
    }
    const next = { year: Number(values.get('year')), month: Number(values.get('month')) || null };
    if (range) {
      next.endYear = Number(values.get('year-end'));
      next.endMonth = Number(values.get('month-end')) || null;
      if (!validRange(next)) {
        setError(t("The end of the range must be on or after the start."));
        return;
      }
    }
    setError('');
    updatePeriod(next);
  }

  return h('form', {
    className: 'period-form', onSubmit, 'aria-label': t("Filter occurrences by period"),
    onKeyDown: event => {
      if (event.key === 'Enter' && event.target.matches('[role="combobox"][aria-expanded="true"]')) {
        event.preventDefault();
      }
    },
  },
    h(PeriodFields, { suffix: '', period, range }),
    range && h(PeriodFields, { suffix: '-end', period, range }),
    h('div', { className: 'period-actions' },
      h(Button, {
        variant: 'outline', 'aria-expanded': range,
        'aria-label': range ? t("Collapse date range") : t("Expand date range"),
        onClick: () => { setRange(!range); setError(''); },
      }, icon(range ? '›' : '‹'), t("Date range")),
      h(Button, { type: 'submit' }, icon('↵'), t("Apply filter")),
      active && h(Button, { variant: 'outline', onClick: () => {
        setRange(false);
        setError('');
        updatePeriod({ year: defaultYear, month: null });
      } }, icon('×'), t("Clear filter")),
    ),
    error && h('p', { className: 'period-error', role: 'alert' }, error),
  );
}

function formatPeriod({ year, month, endYear, endMonth }) {
  const dateLabel = (year, number) => number ? t('{month} {year}', { month: months[number - 1], year }) : String(year);
  if (endYear != null) return t('{start} to {end}', { start: dateLabel(year, month), end: dateLabel(endYear, endMonth) });
  return month ? dateLabel(year, month) : t('Year {year}', { year });
}

function OccurrenceList({ items, selected, onSelect }) {
  return h(Accordion, { className: 'occurrences', size: 'sm', align: 'end' }, ...items.map(item => {
    const title = item.location_label || typeLabels[item.event_type] || item.event_type;
    return h(AccordionItem, {
      key: item.id, className: selected === item.id ? 'occurrence active' : 'occurrence',
      open: selected === item.id,
      onHeadingClick: () => onSelect(selected === item.id ? null : item.id),
      title: h('span', null,
        h('span', { className: 'occurrence-title' }, title),
        h('span', { className: 'occurrence-date' }, occurrenceDate(item))),
    },
        h('div', { className: 'evidence' },
          h('p', null, !item.geometry ? t("Location unavailable on the map") :
            item.location_precision === 'approximate' ? t("Approximate location") : t("Recorded location")),
          item.evidence.length ? h('ul', null, ...item.evidence.map((source, index) => {
            const href = safeEvidenceUrl(source.original_url);
            return h('li', { key: index }, href
              ? h(Link, { href, target: '_blank', rel: 'noopener noreferrer' }, source.source)
              : source.source);
          })) : h('p', null, t("No evidence links.")),
        ),
    );
  }));
}

function CityPage({ period, place, updatePeriod, defaultYear, view }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = usePreference('mapExpanded', false);
  const request = useRef(null);
  const onSelect = useCallback(id => setSelected(id), []);
  const query = periodQuery(period);
  if (place) query.set('place', place);
  const params = query.toString();
  const data = result?.params === params ? result.data : null;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setLoadingMore(false);
    setSelected(null);
    if (demo) {
      setResult({ params, data: demoPage(period) });
      return () => controller.abort();
    }
    readJson(`/api/localities/${localityId}/occurrences?${params}`, controller.signal)
      .then(page => { if (!controller.signal.aborted) setResult({ params, data: page }); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [params, retry]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || loadingMore || data.next_after_id === null) return;
    setLoadingMore(true);
    setError('');
    try {
      const page = await readJson(`/api/localities/${localityId}/occurrences?${params}&after_id=${data.next_after_id}`, controller.signal);
      if (!controller.signal.aborted) {
        setResult({ params, data: { ...page, items: [...data.items, ...page.items] } });
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  const locality = result?.data.locality || (demo ? demoLocality : null);
  const reportHref = !demo && locality ? '/contribuir?municipio=' + localityId : null;
  useEffect(() => {
    document.title = locality ? t('Flood history in {city} | Onde Alaga', { city: locality.name }) : t('Onde Alaga | Flood history');
  }, [locality]);

  return h(React.Fragment, null,
    h('div', { className: 'city-content' },
      h('div', { className: 'container' },
        h('div', { className: 'page-intro' },
          h('div', { className: 'location-heading' },
            h(Link, { href: `/?${params}`, className: 'back-link city-switch',
              title: t("Search another city"), 'aria-label': t("Search another city") }, t("← Change city")),
            !demo && locality?.country_code === 'BR' && brazilianState(locality.subdivision_code)
              && h(Link, { href: territoryHref(period, locality.subdivision_code), className: 'back-link' },
                t('View state totals')),
            h('h1', { className: 'city-title' }, locality ? localityTitle(locality) : t("Municipal history")),
            place && h('p', { className: 'place-filter' }, place, ' · ',
              h(Link, { href: `/municipios/${localityId}?${periodQuery(period)}` }, t("View the whole municipality"))),
            reportHref && h(Link, { href: reportHref }, t('Report a flood')),
            demo && h('span', { className: 'demo-note', title: t("Demo with fictional data") }, t("Fictional data")),
          ),
          h(PeriodForm, { key: params, period, updatePeriod, defaultYear }),
        ),
        !data && !error && h('p', { role: 'status' }, t("Loading occurrences…")),
        error && h(Alert, { className: 'error' },
          error, ' ', !data && h(Button, { variant: 'outline', onClick: () => setRetry(value => value + 1) }, t("Try again")),
        ),
      ),
      result && h('div', { className: expanded ? 'dashboard' : 'container dashboard', 'data-expanded': expanded },
        h('div', { className: 'records-column', id: 'map-records' },
          data && h(Card, { as: 'aside', className: 'records-card', 'aria-label': t("Recorded occurrences") },
            h('div', { className: 'records-summary' },
              h(Badge, { className: `coverage ${data.coverage}` }, coverageLabels[data.coverage]),
              place && h('p', { className: 'coverage-detail' }, t("Municipal coverage")),
              h('div', { className: 'total', role: 'status' },
                h('strong', null, new Intl.NumberFormat(locale).format(data.total)),
                h('span', null, data.total === 1 ? t("recorded occurrence") : t("recorded occurrences")),
              ),
              h('p', { className: 'period-label' }, formatPeriod(period)),
            ),
            data.items.length
              ? h(OccurrenceList, { items: data.items, selected, onSelect })
              : h('p', { className: 'empty' }, data.coverage === 'unknown'
                  ? t("No records or known coverage for this period.")
                  : t("No occurrences found in the sources consulted for this period.")),
            data.next_after_id !== null && h(Button, { variant: 'outline', className: 'more', onClick: loadMore, disabled: loadingMore },
              loadingMore ? t("Loading…") : t("Load more occurrences")),
          ),
          h('div', { className: 'records-ads' }, h(AdSlot), h(AdSlot)),
        ),
        h(OccurrenceMap, {
          items: data?.items, loading: !data && !error, selected: data ? selected : null,
          onSelect, view, expanded, reportHref, latestPublishedAt: data?.latest_published_at,
          total: data?.total, toggleExpanded: () => setExpanded(!expanded),
        }),
      ),
    ),
    h(NewsStrip, { key: locality?.id ?? locality?.name ?? 'country', locality }),
  );
}

function App() {
  const defaultYear = demo ? 2026 : new Date().getFullYear();
  const [search, setSearch] = useState(location.search);
  const period = readPeriod(search, defaultYear);
  const params = new URLSearchParams(search);
  const place = localityId ? params.get('place')?.slice(0, 500) : null;
  const view = params.get('view');
  const requestedState = path === '/pesquisar' ? params.get('uf') : null;
  const subdivision = brazilianState(requestedState) ? requestedState : null;
  const capitalCode = path === '/pesquisar' ? brazilianState(params.get('capital')) : null;
  useEffect(() => {
    const onLocation = () => setSearch(location.search);
    addEventListener('popstate', onLocation);
    return () => removeEventListener('popstate', onLocation);
  }, []);

  useEffect(() => {
    if (pageTitle) document.title = `${pageTitle} | Onde Alaga`;
    else if (!demo && !localityId) document.title = t('Onde Alaga | Flood history');
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  function updatePeriod(next) {
    const nextParams = periodQuery(next);
    if (place) nextParams.set('place', place);
    if (subdivision) nextParams.set('uf', subdivision);
    if (capitalCode) nextParams.set('capital', capitalCode);
    if (params.has('lang')) nextParams.set('lang', params.get('lang'));
    const query = `?${nextParams}`;
    if (location.search !== query) history.pushState(null, '', query + location.hash);
    setSearch(query);
  }

  if (demo || localityId) return h(CityPage, { period, place, updatePeriod, defaultYear, view });
  if (pageTitle) return h(SitePage, { path });
  return h(React.Fragment, null,
    path !== '/pesquisar' && h('section', { className: 'home-hero', id: 'pesquisar' },
      h(HomeBackground),
      h('div', { className: 'home' },
        h('div', { className: 'home-main' },
          h('h1', null, t("Where has it flooded?")),
          h('p', { className: 'home-summary' }, t("A public hub for flood information. It brings together public agency data and community reports, with help from artificial intelligence.")),
          h(LocalitySearch, { period }),
          h(Link, { className: 'back-link', href: territoryHref(period) }, t('Browse by state')),
          h(Link, { className: 'back-link', href: '/demo' }, t("Explore the demo map →")),
        ),
        h('nav', { className: 'home-guide', 'aria-label': t('Useful resources') },
          h(Link, { href: '/como-agir', className: 'home-guide-link' }, t('What to do'), h(Icon, { name: 'chevron-right' })),
          h(Link, { href: '/noticias', className: 'home-guide-link' }, t('Flood news'), h(Icon, { name: 'chevron-right' })),
          h(Link, { href: '/campanhas', className: 'home-guide-link' }, t('Campaigns'), h(Icon, { name: 'chevron-right' })),
        ),
      ),
    ),
    path === '/pesquisar' && h('div', { className: 'container national-search' },
      h(LocalitySearch, { key: capitalCode, period, capitalCode })),
    h(TerritorialSummary, { period, subdivision, showMap: path === '/pesquisar',
      filters: h(PeriodForm, { key: periodQuery(period).toString(), period, updatePeriod, defaultYear }) }),
    h(NewsStrip),
  );
}

createRoot(document.getElementById('site-header')).render(h(SiteHeader));
createRoot(document.getElementById('app')).render(h(App));
createRoot(document.getElementById('site-footer')).render(h(SiteFooter));
