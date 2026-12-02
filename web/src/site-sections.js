import React, { createElement as h, useEffect, useId, useRef, useState } from 'react';
import { AccountPage, useAccount } from './account.js';
import { CommunityReportPage } from './community-report.js';
import { EditorialPage } from './editorial.js';
import { Icon } from './ui/icons.js';
import { changeLocale, locale, t } from './i18n.js';
import { countryName } from './map-geography.js';
import { fallbackNewsImage, newsEdition, newsEditionGroups, visibleNews } from './news.js';
import { usePreference } from './preferences.js';
import { campaignFeed, emergencyNumbers, floodGuidance } from './public-guidance.js';
import { safeEvidenceUrl } from './query.js';
import { AdSlot, Button, Link } from './ui/primitives.js';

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
  const session = useAccount();
  const links = session?.authenticated ? [[t('My account'), '/entrar']] : accountLinks;
  return h('header', { className: 'topbar', onKeyDown: event => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      toggle.current?.querySelector('button')?.focus();
    }
  } },
    h('div', { className: 'topbar-inner' },
      h(Link, { className: 'wordmark', href: '/' },
        h('img', { src: '/assets/onde-alaga-logo.png', alt: 'onde alaga?', width: 297, height: 54 }),
      ),
      h('div', { className: 'menu-toggle', ref: toggle },
        h(Button, { variant: 'outline', 'aria-expanded': open, 'aria-controls': 'main-navigation', onClick: () => setOpen(!open) },
          open ? t("Close menu") : 'Menu'),
      ),
      h('nav', { id: 'main-navigation', className: 'site-navigation', 'data-open': open, 'aria-label': t("Main navigation") },
        ...navigation.map(([label, href]) => h(Link, {
          key: href, href, 'aria-current': currentPage(href), onClick: () => setOpen(false),
        }, label)),
      ),
      h('nav', { className: 'account-links', 'aria-label': t("Account") },
        h('div', { className: 'site-language', role: 'group', 'aria-label': t('Language') },
          h(Icon, { name: 'globe2', className: 'site-language-globe' }),
          ...languages.map(({ code, flag, label }) => h(Button, {
            key: code, type: 'button', lang: code, title: label, 'aria-label': label,
            'aria-pressed': locale === code, onClick: () => { if (locale !== code) changeLocale(code); },
          }, h('img', { src: `/assets/vendor/flags/${flag}.svg`, alt: '', width: 20, height: 15 }))),
        ),
        ...links.map(([label, href]) => h(Link, {
          key: href, href, 'aria-current': currentPage(href),
        }, label)),
      ),
    ),
  );
}

export function SiteFooter() {
  const link = (label, href) => h('li', { key: href }, h(Link, { href }, t(label)));
  return h('footer', { className: 'site-footer' },
    h('div', { className: 'container' },
      h('div', { className: 'footer-grid' },
        h('div', null,
          h(Link, { className: 'footer-name', href: '/' }, 'Onde Alaga'),
          h('p', { className: 'footer-summary' }, t('Public map of flood records in Brazil.')),
        ),
        h('nav', { 'aria-labelledby': 'footer-resources' },
          h('h2', { id: 'footer-resources' }, t('Useful resources')),
          h('ul', null,
            link('Search the map', '/pesquisar'),
            link('What to do', '/como-agir'),
            link('Useful numbers', '/telefones-uteis'),
          ),
        ),
        h('nav', { 'aria-labelledby': 'footer-project' },
          h('h2', { id: 'footer-project' }, t('Project')),
          h('ul', null,
            link('About', '/sobre'),
            h('li', null, h(NewTabLink, { href: 'https://github.com/fillsanches/ondealaga' }, t('Project GitHub'))),
            h('li', null, h(NewTabLink, { href: 'https://github.com/fillsanches/ondealaga/blob/main/LICENSE' }, t('MIT License'))),
          ),
        ),
      ),
      h('p', { className: 'footer-credit' }, t('Created by'), ' ',
        h(NewTabLink, { href: 'https://www.linkedin.com/in/fellipesanches/' }, 'Fellipe Sanches')),
    ),
  );
}

export function NewsStrip({ locality }) {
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
          h('h2', { id: 'news-title' }, t("Flood news")),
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
    h(Icon, { name: 'chevron-' + icon, className: 'news-arrow-icon' }),
  );
}

function SectionTitle({ icon, id, children }) {
  return h('h1', { id, className: 'city-title section-title' },
    icon && h('span', { className: 'section-title-mark', 'aria-hidden': true },
      h(Icon, { name: 'water' }), h(Icon, { name: icon })),
    children);
}

function NewTabLink({ children, iconInTitle = false, ...props }) {
  return h(Link, { ...props, target: '_blank', rel: 'noopener noreferrer' },
    children, !iconInTitle && h(React.Fragment, null, ' ',
      h(Icon, { name: 'box-arrow-up-right', className: 'external-link-icon' })),
    h('span', { className: 'new-tab-label' }, t(' (opens in a new tab)')));
}

function ImageCredit({ image }) {
  return h(NewTabLink, { href: safeEvidenceUrl(image.source_url) },
    image.illustrative ? t("Illustrative image · ") : t("Photo · "), image.credit);
}

function NewsCard({ article, tone }) {
  const image = article.image;
  const href = article.slug ? `/noticias/${article.slug}` : safeEvidenceUrl(article.url);
  return h('div', { className: 'news-card', 'data-tone': tone },
    h(NewTabLink, { className: 'news-card-link', href, iconInTitle: true },
      h('img', { className: 'news-photo', src: safeEvidenceUrl(image.url), alt: '', loading: 'lazy',
        onError: event => { event.currentTarget.hidden = true; } }),
      h('span', { className: 'news-scope' }, article.city ?? article.state ?? article.country),
      h('span', { className: 'news-card-copy' },
        h('strong', null, article.title, ' ', h('span', { className: 'external-link-icon', 'aria-hidden': true })),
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
    h(Link, { className: 'back-link', href: '/noticias' }, t("← News")),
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
      h(NewTabLink, { href: safeEvidenceUrl(article.url) }, t("Read the original source")),
    ),
  );
}

function Story({ article, lead = false }) {
  const href = article.slug ? `/noticias/${article.slug}` : safeEvidenceUrl(article.url);
  return h('article', { className: lead ? 'edition-lead' : 'edition-story' },
    h('div', { className: 'edition-frame' },
      h('img', { src: safeEvidenceUrl(article.image.url), alt: '',
        loading: lead ? 'eager' : 'lazy', onError: event => { event.currentTarget.hidden = true; } }),
      lead && h('h2', { className: 'edition-lead-title' }, h(NewTabLink, { href }, article.title))),
    h('div', { className: 'edition-copy' },
      h('p', { className: 'article-byline' }, article.city ?? article.state ?? article.country),
      !lead && h('h3', null, h(NewTabLink, { href }, article.title)),
      h('p', { className: 'article-byline' }, article.source, ' · ',
        h('time', { dateTime: article.date }, dateFormat.format(new Date(article.date)))),
      h('p', { className: 'edition-credit' }, h(ImageCredit, { image: article.image }))),
  );
}

function NewsEdition() {
  const [published, setPublished] = useState([]);
  const [lead, ...rest] = newsEdition(published);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/news?country=BR&all_regions=true', { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then(items => { if (!controller.signal.aborted) setPublished(items); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return h('section', { className: 'container site-page news-edition', 'aria-labelledby': 'edition-title' },
    h('header', { className: 'edition-heading' },
      h(SectionTitle, { id: 'edition-title', icon: 'newspaper' }, t('Flood news')),
      h('p', null, t('Selected news with links to the original sources.'))),
    lead && h(Story, { article: lead, lead: true }),
    rest.length > 0 && h('section', { className: 'edition-latest', 'aria-labelledby': 'edition-latest-title' },
      h('h2', { id: 'edition-latest-title' }, t('More news')),
      ...newsEditionGroups(rest).map(({ columns, stories }) => h('div', {
        className: 'edition-grid', key: stories[0].url, 'data-columns': columns,
      }, ...stories.map(article => h(Story, { key: article.url, article }))))),
  );
}

function GuidancePage() {
  return h(React.Fragment, null,
    ...floodGuidance.map(({ title, items }) => h('section', { className: 'guidance-block', key: title },
      h('h2', null, t(title)), h('ul', null, ...items.map(item => h('li', { key: item }, t(item)))))),
    h('p', null,
      h(Link, { href: 'https://www.defesacivil.pr.gov.br/Pagina/Alagamento' }, t('Civil Defense guidance')),
      ' · ', h(Link, { href: 'https://www.gov.br/mdr/pt-br/assuntos/protecao-e-defesa-civil/chuvas_intensas.pdf' },
        t('National Civil Defense guide'))));
}

function UsefulNumbers() {
  return h(React.Fragment, null,
    h('ul', { className: 'emergency-list' }, ...emergencyNumbers.map(([number, service, details]) =>
      h('li', { key: number },
        h('h2', null, t(service)),
        h('p', null, t(details)),
        h(Link, { className: 'emergency-call', href: `tel:${number}`,
          'aria-label': t('Call {service} at {number}', { service: t(service), number }) },
        h(Icon, { name: 'telephone-fill', className: 'phone-icon' }), h('strong', null, number))))),
    h('h2', null, t('Keep a paper copy')),
    h('p', null, t('Write down numbers for family, trusted neighbors and someone who can offer shelter. Keep the list where you can find it if your phone is unavailable.')),
    h(Link, { href: 'https://www.gov.br/mcom/pt-br/noticias/2026/setembro/emergencia-voce-sabe-para-quem-ligar-quando-precisa-de-ajuda/' },
      t('Official emergency numbers')));
}

function CampaignsPage() {
  return h('ul', { className: 'campaign-feed' }, ...campaignFeed().map((campaign, index) => {
    const image = fallbackNewsImage(index);
    return h('li', { key: campaign.url }, h('article', { className: 'campaign-item' },
      h('div', null,
        h('p', { className: 'article-byline' }, campaign.place, ' · ',
          h('time', { dateTime: campaign.date }, dateFormat.format(new Date(campaign.date)))),
        h('h2', null, t(campaign.title)),
        h('p', null, t(campaign.description)),
        h('p', { className: 'campaign-links' },
          campaign.closed && h('span', null, t(campaign.archived && !campaign.endsOn ? 'Archived' : 'Closed')),
          campaign.endsOn && h('span', null, t('End date: '),
            h('time', { dateTime: campaign.endsOn }, dateFormat.format(new Date(campaign.endsOn)))),
          h(NewTabLink, { href: campaign.url }, t(campaign.closed ? 'See the official record' : 'See the campaign')))),
      h('figure', null,
        h('img', { src: safeEvidenceUrl(image.url), alt: '', loading: 'lazy',
          onError: event => { event.currentTarget.hidden = true; } }),
        h('figcaption', null, h(ImageCredit, { image })))),
    );
  }));
}

const informationalPages = {
  '/como-agir': { title: t('What to do'), icon: 'exclamation-triangle', content: () => h(GuidancePage) },
  '/telefones-uteis': { title: t('Useful numbers'), icon: 'telephone-fill', content: () => h(UsefulNumbers) },
  '/campanhas': { title: t('Campaigns'), icon: 'heart-fill', content: () => h(CampaignsPage) },
  '/sobre': {
    title: t('About'),
    content: () => h(React.Fragment, null,
      h('h2', null, t('Why Onde Alaga exists')),
      h('p', null, t('In 2015, my mother lost many belongings when her home in Maricá, Rio de Janeiro, flooded. I created Onde Alaga so others could check the local history and prepare before moving.')),
      h('p', null, t('The map helps people prepare to live in places exposed to flooding and gives communities evidence to ask authorities for improvements. It does not classify any area as unfit for housing.')),
      h('h2', null, t('Where the data comes from')),
      h('p', null, t('The map brings together historical records and links to their evidence. Open an occurrence to check the original source, such as a public-agency report or a news article. Coverage indicates how much of the selected period is documented. A period with no records does not mean there is no flood risk.')),
      h('section', { 'aria-labelledby': 'map-credits' },
        h('h2', { id: 'map-credits' }, t("Map credits")),
        h('p', null, t("Cartography © "), h(Link, { href: 'https://www.openstreetmap.org/copyright' },
          t("OpenStreetMap contributors")), t(". Displayed with "), h(Link, { href: 'https://leafletjs.com/' }, 'Leaflet'), '.'),
      ),
    ),
  },
  '/contribuir': { title: t('Report a flood'), content: () => h(CommunityReportPage) },
  '/editorial': { title: t('Editorial review'), content: () => h(EditorialPage) },
  '/entrar': { title: t("Sign in"), content: () => h(AccountPage) },
  '/cadastrar': { title: t("Sign up"), content: () => h(AccountPage, { registering: true }) },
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
  if (path === '/noticias') return h(NewsEdition);
  if (path.startsWith('/noticias/')) return h(NewsArticle, { slug: path.slice('/noticias/'.length) });
  const page = informationalPages[path];
  return h('section', { className: 'container site-page' },
    h(SectionTitle, { icon: page.icon }, page.title),
    h('div', { className: 'site-page-content' }, page.content(), path === '/sobre' && h(MapProposal)),
  );
}
