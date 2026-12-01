const country = 'BR';
const sp = 'SP';
const capital = 'São Paulo';

// Curated links and publication dates from the original sources.
export const articles = [
  { title: 'São Paulo entrou em estado de atenção para alagamentos', source: 'CGE São Paulo', date: '2026-11-24', country, state: sp, city: capital, url: 'https://cge.prefeitura.sp.gov.br/v3/noticias.jsp?id=56529' },
  { title: 'CGE registrou novo estado de atenção na capital paulista', source: 'CGE São Paulo', date: '2026-11-13', country, state: sp, city: capital, url: 'https://cge.prefeitura.sp.gov.br/v3/noticias.jsp?id=56421' },
  { title: 'Defesa Civil alertou para chuva forte no litoral paulista', source: 'Governo de São Paulo', date: '2026-11-24', country, state: sp, url: 'https://www.comunicacao.sp.gov.br/secom/canais_de_comunica%C3%A7%C3%A3o/not%C3%ADcias/defesa%2Bcivil%2Balerta%2Bpara%2Bchuva%2Bforte%2Bno%2Blitoral%2Bpaulista%2Bentre%2Bquarta%2Be%2Bquinta%2Bfeira%2Be%2Bapoia%2Bcidades%2Batingidas' },
  { title: 'Defesa Civil reforçou o aviso de chuva forte em São Paulo', source: 'Governo de São Paulo', date: '2026-11-21', country, state: sp, url: 'https://www.comunicacao.sp.gov.br/secom/canais_de_comunica%C3%A7%C3%A3o/not%C3%ADcias/defesa%2Bcivil%2Breforca%2Balerta%2Bpara%2Bchuva%2Bforte%2Bem%2Btodo%2Bo%2Bestado%2Bde%2Bsp%2Bentre%2Bdomingo%2B22%2Be%2Bterca%2Bfeira%2B24' },
  { title: 'INMET divulgou a previsão de chuva de 23 a 30 de novembro', source: 'INMET', date: '2026-11-23', country, url: 'https://portal.inmet.gov.br/noticias/inmet-divulga-previs%C3%A3o-para-semana-de-23-a-30-de-novembro-de-2026' },
  { title: 'Boletim do El Niño analisa os próximos meses no Brasil', source: 'INMET', date: '2026-10-29', country, url: 'https://portal.inmet.gov.br/noticias/painel-el-ni%C3%B1o-boletim-de-outubro-%C3%A9-divulgado' },
  { title: 'INMET publicou a previsão climática de novembro', source: 'INMET', date: '2026-10-28', country, url: 'https://portal.inmet.gov.br/noticias/novembro-como-ser%C3%A1-o-clima-no-brasil-5' },
  { title: 'Previsão de outubro indicou chuva acima da média em parte do país', source: 'INMET', date: '2026-09-25', country, url: 'https://portal.inmet.gov.br/noticias/outubro-como-ser%C3%A1-o-clima-no-brasil-5' },
  { title: 'Defesa Civil divulgou alerta de tempestades em três regiões', source: 'Defesa Civil Nacional', date: '2026-09-09', country, url: 'https://www.gov.br/mdr/pt-br/noticias/alerta-para-tempestade-no-sul-sao-paulo-e-mato-grosso-do-sul' },
  { title: 'Campanha de prevenção reconheceu iniciativas de todo o Brasil', source: 'Cemaden Educação', date: '2026-07-01', country, url: 'https://educacao.cemaden.gov.br/9a-campanha-nacional-aprenderparaprevenir-cidades-sem-risco-reconhece-iniciativas-de-todo-o-pais-e-fortalece-rede-nacional-de-educacao-para-prevencao-de-riscos-de-desastres/' },
];

const stockPhotos = [
  {
    url: 'https://images.pexels.com/photos/28447761/pexels-photo-28447761.jpeg?auto=compress&cs=tinysrgb&w=720',
    source_url: 'https://www.pexels.com/photo/28447761/',
    credit: 'Helena Jankovičová Kováčová / Pexels',
    illustrative: true,
  },
  {
    url: 'https://images.pexels.com/photos/13865772/pexels-photo-13865772.jpeg?auto=compress&cs=tinysrgb&w=720',
    source_url: 'https://www.pexels.com/photo/13865772/',
    credit: 'Connor Scott McManus / Pexels',
    illustrative: true,
  },
  {
    url: 'https://images.pexels.com/photos/13782356/pexels-photo-13782356.jpeg?auto=compress&cs=tinysrgb&w=720',
    source_url: 'https://www.pexels.com/photo/13782356/',
    credit: 'Aleksandr Gorlov / Pexels',
    illustrative: true,
  },
];

export function fallbackNewsImage(index = 0) {
  return stockPhotos[index % stockPhotos.length];
}

export function visibleNews(published, locality) {
  const byUrl = new Map(articles.map(article => [article.url, article]));
  for (const article of published) byUrl.set(article.url, article);
  return selectNews([...byUrl.values()], locality).map((article, index) => ({
    ...article, image: article.image ?? fallbackNewsImage(index),
  }));
}

export function newsEdition(published) {
  const byUrl = new Map(articles.map(article => [article.url, article]));
  for (const article of published) byUrl.set(article.url, article);
  return [...byUrl.values()].filter(article => article.country === country)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((article, index) => ({ ...article, image: article.image ?? fallbackNewsImage(index) }));
}

export function newsEditionGroups(stories) {
  const groups = [];
  let offset = 0;
  while (offset < stories.length) {
    const size = groups.length % 2 === 0 ? 4 : 3;
    groups.push({ columns: size === 4 ? 2 : 3, stories: stories.slice(offset, offset + size) });
    offset += size;
  }
  return groups;
}

export function selectNews(items, locality) {
  const nation = locality?.country_code ?? country;
  const subdivision = locality?.subdivision_code;
  const state = subdivision?.startsWith(`${nation}-`) ? subdivision.slice(3) : subdivision;
  const rank = article => {
    if (article.country !== nation) return -1;
    if (article.city) return article.state === state
      && article.city.toLowerCase() === locality?.name?.toLowerCase() ? 0 : -1;
    if (article.state) return article.state === state ? 1 : -1;
    return 2;
  };
  return items.map(article => ({ article, rank: rank(article) }))
    .filter(item => item.rank >= 0)
    .sort((a, b) => a.rank - b.rank || b.article.date.localeCompare(a.article.date))
    .slice(0, 6)
    .map(item => item.article);
}
