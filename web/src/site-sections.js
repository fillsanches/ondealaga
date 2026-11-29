import { changeLocale, locale, t } from './i18n.js';
import { countryName } from './map-geography.js';
import { fallbackNewsImage, visibleNews } from './news.js';
import { usePreference } from './preferences.js';
import { safeEvidenceUrl } from './query.js';
import { AdSlot, Button } from './ui/primitives.js';

const { createElement: h, useEffect, useId, useRef, useState } = globalThis.React;
const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
const navigation = [
  [t("Search the map"), '/pesquisar'], [t("What to do"), '/como-agir'],
  [t("Useful numbers"), '/telefones-uteis'], [t("News"), '/noticias'],
  [t("Campaigns"), '/campanhas'], [t("About"), '/sobre'],
];

const accountLinks = [[t("Sign in"), '/entrar'], [t("Sign up"), '/cadastrar']];
const languages = [
  { code: 'pt-BR', flag: 'br', label: 'Português do Brasil' },
  { code: 'en', flag: 'us', label: 'English' },
];
const currentPage = href => {
  const pathname = location.pathname;
  return href === pathname || (href === '/pesquisar' && pathname === '/')
    || (href === '/noticias' && pathname.startsWith('/noticias/')) ? 'page' : undefined;
};

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  return h('header', { className: 'topbar', onKeyDown: event => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      toggle.current?.querySelector('button')?.focus();
    }
  } },
    h('div', { className: 'topbar-inner' },
      h('a', { className: 'wordmark', href: '/' },
        h('img', { src: '/assets/onde-alaga-logo.png', alt: 'onde alaga?', width: 2172, height: 724 }),
      ),
      h('div', { className: 'menu-toggle', ref: toggle },
        h(Button, { variant: 'outline', 'aria-expanded': open, 'aria-controls': 'main-navigation', onClick: () => setOpen(!open) },
          open ? t("Close menu") : 'Menu'),
      ),
      h('nav', { id: 'main-navigation', className: 'site-navigation', 'data-open': open, 'aria-label': t("Main navigation") },
        ...navigation.map(([label, href]) => h('a', {
          key: href, href, 'aria-current': currentPage(href), onClick: () => setOpen(false),
        }, label)),
      ),
      h('nav', { className: 'account-links', 'aria-label': t("Account") },
        h('div', { className: 'site-language', role: 'group', 'aria-label': t('Language') },
          h('span', { className: 'site-language-globe', 'aria-hidden': true }),
          ...languages.map(({ code, flag, label }) => h('button', {
            key: code, type: 'button', lang: code, title: label, 'aria-label': label,
            'aria-pressed': locale === code, onClick: () => { if (locale !== code) changeLocale(code); },
          }, h('img', { src: `/assets/vendor/flags/${flag}.svg`, alt: '', width: 20, height: 15 }))),
        ),
        ...accountLinks.map(([label, href]) => h('a', {
          key: href, href, 'aria-current': currentPage(href),
        }, label)),
      ),
    ),
  );
}

export function NewsStrip({ locality, standalone = false }) {
  const list = useRef(null);
  const contentId = useId();
  const [collapsed, setCollapsed] = usePreference('newsCollapsed', false);
  const [published, setPublished] = useState([]);
  const params = new URLSearchParams({ country: locality?.country_code ?? 'BR' });
  if (locality?.subdivision_code) params.set('state', locality.subdivision_code);
  if (locality?.name) params.set('city', locality.name);
  const query = params.toString();
  const news = visibleNews(published, locality);

  useEffect(() => {
    if (collapsed) return;
    const controller = new AbortController();
    fetch(`/api/news?${query}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then(items => { if (!controller.signal.aborted) setPublished(items); })
      .catch(() => { if (!controller.signal.aborted) setPublished([]); });
    return () => controller.abort();
  }, [query, collapsed]);

  function move(direction) {
    list.current.scrollBy({ left: direction * list.current.clientWidth * .88 });
  }

  return h('section', { id: 'noticias', className: 'news-section', 'aria-labelledby': 'news-title' },
    h('div', { className: 'container' },
      h('div', { className: 'news-heading' },
        h('div', null,
          h(standalone ? 'h1' : 'h2', { id: 'news-title' }, t("Flood news")),
          h('p', null, t("Selected news with links to the original sources.")),
        ),
        h('div', { className: 'news-controls' },
          !collapsed && news.length > 1 && h(React.Fragment, null,
            h(NewsArrow, { icon: 'left', onClick: () => move(-1), 'aria-label': t("Previous stories") }),
            h(NewsArrow, { icon: 'right', onClick: () => move(1), 'aria-label': t("Next stories") }),
          ),
        ),
      ),
      h('div', { className: 'news-track', 'data-collapsed': collapsed },
        h(NewsArrow, { icon: collapsed ? 'down' : 'up', className: 'news-arrow news-collapse',
          'aria-controls': contentId, 'aria-expanded': !collapsed,
          'aria-label': collapsed ? t("Expand news") : t("Collapse news"),
          onClick: () => setCollapsed(!collapsed) }),
        h('div', { id: contentId, hidden: collapsed },
          !collapsed && news.length === 0 && h('p', null, t("No news available for this region.")),
          !collapsed && news.length > 0 && h('ul', { className: 'news-list', ref: list }, ...news.flatMap((article, index) => {
            const item = h('li', { key: article.url }, h(NewsCard, { article, tone: index % 3 }));
            return index % 2 === 1
              ? [item, h('li', { key: `ad-${article.url}`, className: 'news-ad' }, h(AdSlot))]
              : [item];
          })),
        ),
      ),
    ),
  );
}

function NewsArrow({ icon, className = 'news-arrow', ...props }) {
  return h(Button, { variant: 'outline', className, ...props },
    h('span', { className: 'news-arrow-icon', 'aria-hidden': true,
      style: { '--news-arrow-icon': `url('/assets/vendor/icons/chevron-${icon}.svg')` } }),
  );
}

function ImageCredit({ image }) {
  return h('a', { href: safeEvidenceUrl(image.source_url), target: '_blank', rel: 'noopener noreferrer' },
    image.illustrative ? t("Illustrative image · ") : t("Photo · "), image.credit);
}

function NewsCard({ article, tone }) {
  const image = article.image;
  const href = article.slug ? `/noticias/${article.slug}` : safeEvidenceUrl(article.url);
  return h('div', { className: 'news-card', 'data-tone': tone },
    h('a', { className: 'news-card-link', href },
      h('img', { className: 'news-photo', src: safeEvidenceUrl(image.url), alt: '', loading: 'lazy',
        onError: event => { event.currentTarget.hidden = true; } }),
      h('span', { className: 'news-scope' }, article.city ?? article.state ?? article.country),
      h('span', { className: 'news-card-copy' },
        h('strong', null, article.title),
        h('span', { className: 'news-meta' }, article.source, ' · ',
          h('time', { dateTime: article.date }, dateFormat.format(new Date(article.date)))),
      ),
    ),
    h('span', { className: 'news-credit' }, h(ImageCredit, { image })),
  );
}

function NewsArticle({ slug }) {
  const [article, setArticle] = useState(null);
  const [error, setError] = useState('');
  const image = article?.image ?? fallbackNewsImage();
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/news/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(response.status === 404
          ? t("News article not found.") : t("Could not load the news article."));
        return response.json();
      })
      .then(item => {
        if (controller.signal.aborted) return;
        setArticle(item);
        document.title = `${item.title} | Onde Alaga`;
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [slug]);

  return h('article', { className: 'container site-page news-article' },
    h('a', { className: 'back-link', href: '/noticias' }, t("← News")),
    error && h('p', { role: 'alert' }, error),
    !error && !article && h('p', { role: 'status' }, t("Loading news article.")),
    article && h(React.Fragment, null,
      h('h1', { className: 'city-title' }, article.title),
      h('p', { className: 'article-byline' }, article.source, ' · ',
        h('time', { dateTime: article.date }, dateFormat.format(new Date(article.date)))),
      h('figure', null,
        h('img', { src: safeEvidenceUrl(image.url), alt: image.description ?? '',
          onError: event => { event.currentTarget.closest('figure').hidden = true; } }),
        h('figcaption', null, h(ImageCredit, { image }))),
      article.mode === 'summary' && h('p', { className: 'article-byline' }, t("Editorial summary")),
      h('div', { className: 'site-page-content' },
        ...article.body.split(/\n\s*\n/).map((paragraph, index) => h('p', { key: index }, paragraph)),
      ),
      h('a', { href: safeEvidenceUrl(article.url), rel: 'noopener noreferrer' }, t("Read the original source")),
    ),
  );
}

const informationalPages = {
  '/como-agir': {
    title: t("What to do"),
    content: () => h(React.Fragment, null,
      h('p', null, t("Avoid crossing flooded areas on foot or by car.")),
      h('a', { href: 'https://www.defesacivil.pr.gov.br/Pagina/Alagamento' }, t("Civil Defense guidance")),
    ),
  },
  '/telefones-uteis': {
    title: t("Useful numbers"),
    content: () => h('ul', null,
      h('li', null, h('a', { href: 'tel:199' }, t("199 · Civil Defense"))),
      h('li', null, h('a', { href: 'tel:193' }, t("193 · Fire Department"))),
    ),
  },
  '/campanhas': {
    title: t("Campaigns"),
    content: () => h('a', { href: 'https://educacao.cemaden.gov.br/campanhacidades/edicao-2026/' },
      'Cidades Sem Risco · Cemaden Educação'),
  },
  '/sobre': {
    title: t("About"),
    content: () => h(React.Fragment, null,
      h('p', null, t("Onde Alaga brings together historical occurrences, evidence, and information on source coverage.")),
      h('section', { 'aria-labelledby': 'map-credits' },
        h('h2', { id: 'map-credits' }, t("Map credits")),
        h('p', null, t("Cartography © "), h('a', { href: 'https://www.openstreetmap.org/copyright' },
          t("OpenStreetMap contributors")), t(". Displayed with "), h('a', { href: 'https://leafletjs.com/' }, 'Leaflet'), '.'),
      ),
    ),
  },
  '/entrar': { title: t("Sign in"), content: () => h('p', null, t("Account sign-in is not yet available.")) },
  '/cadastrar': { title: t("Sign up"), content: () => h('p', null, t("Account registration is not yet available.")) },
};

export function getPageTitle(path) {
  if (path === '/noticias' || path.startsWith('/noticias/')) return t("Flood news");
  return informationalPages[path]?.title;
}

function MapProposal() {
  const query = new URLSearchParams(location.search);
  if (query.get('assunto') !== 'novo-mapa') return null;
  const name = countryName(query.get('pais'));
  return h('section', { 'aria-labelledby': 'map-proposal-title' },
    h('h2', { id: 'map-proposal-title' }, t("Create a map for a place or region not yet covered")),
    h('p', null, name ? t('Selected region: {name}.', { name }) : t('Region selected on the map.')),
  );
}

export function SitePage({ path }) {
  if (path === '/noticias') return h(NewsStrip, { standalone: true });
  if (path.startsWith('/noticias/')) return h(NewsArticle, { slug: path.slice('/noticias/'.length) });
  const page = informationalPages[path];
  return h('section', { className: 'container site-page' },
    h('h1', { className: 'city-title' }, page.title),
    h('div', { className: 'site-page-content' }, page.content(), path === '/sobre' && h(MapProposal)),
  );
}
