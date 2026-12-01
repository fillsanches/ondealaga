# Guia do frontend

## Idioma

O site define o idioma da implantação na meta tag `site-locale` em
`web/index.html`. O Onde Alaga usa `pt-BR`, e o fallback da plataforma
é `en`. O seletor guarda a escolha no navegador. Um parâmetro `lang`
válido tem prioridade para a página acessada.

Usar `t()` para textos de interface e `Intl` para datas, números e
nomes de regiões. As chaves em inglês funcionam como texto padrão e
`web/src/locale-pt-br.js` contém o catálogo português. Preservar o
texto original de notícias, evidências e nomes de localidades.

## Componentes e tema

Usar o catálogo do [shadcn/ui](https://ui.shadcn.com/docs/components) como
padrão dos controles e dos estados da interface. O Leaflet renderiza o
mapa, os controles de zoom e as camadas geográficas.

O build atual distribui módulos JavaScript e CSS sem transformação de JSX.
`web/src/ui/primitives.js` contém as adaptações locais de `Button`, `Input`,
`NativeSelect`, `Card`, `Badge` e `Alert`. A composição e os estilos são
identificados por `data-slot`. `web/src/ui/combobox.js` implementa localmente
o padrão de combobox editável com lista. Esses módulos são adaptações para
o build atual. A instalação oficial do shadcn/ui, com suas dependências
originais e o tema compilado, é a próxima etapa da adoção do catálogo.
Consulte a [instalação oficial para Vite](https://ui.shadcn.com/docs/installation/vite)
ao migrar o build. Valide as dependências com `npm ci` e versione o lockfile.

| Necessidade | Componente ou estilo reutilizável |
| --- | --- |
| Ação principal e ação secundária | `Button` com variantes `default` e `outline` |
| Busca por município | `Input` com rótulo e `Button` dentro de `Card` |
| Filtrar período | `Combobox` para ano e `NativeSelect` para mês |
| Cobertura das fontes | `Badge` com texto para total, parcial ou desconhecida |
| Falha recuperável | `Alert` com ação para tentar novamente |
| Evidências expansíveis | Elemento `details` em cada item da lista, sincronizado com a seleção do mapa |

Definir cores, raios e espaçamento em `web/src/styles.css`. Aplicar as
variantes nos componentes reutilizáveis. Preservar rótulos, foco visível,
navegação por teclado e mensagens de carregamento, erro e lista vazia.

## Filtros e layout

- O ano abre com as opções recentes em ordem decrescente. A lista tem
  oito linhas visíveis em alturas usuais e rolagem para as demais. Em
  telas baixas, a lista se ajusta à altura disponível. A lista vai até
  1970 e o campo permite digitar qualquer ano aceito pela API, de 1 a 9999.
  O ano inicial da lista é uma escolha de navegação. A cobertura depende
  das fontes disponíveis em cada município e período.
- Usar setas para navegar, Enter para escolher e Escape para fechar o menu.
  A busca por ano é editável e os filtros aplicados ficam na URL.
- Usar um contêiner fluido com recuo lateral de 12 px e largura máxima de
  96 rem. Em telas largas, usar duas colunas. Em telas estreitas, empilhar
  o mapa e a lista. Usar `city-title` para títulos compactos (18 a 24 px),
  `--text-ui` para controles (14 px) e `--control-height` para sua altura
  (40 px no desktop e 44 px no celular). Os filtros do mapa usam 36 px
  no desktop e mantêm 44 px no celular.
- Posicionar os rótulos à esquerda dos campos. O modo de intervalo tem
  início e fim inclusivos. O mês inicial vazio começa em janeiro e o final
  vazio termina em dezembro. O botão **Limpar filtro** volta ao ano padrão
  e conserva o local pesquisado.
- Definir cores e medidas compartilhadas em `web/src/theme.css`. Usar
  `--primary` para a ação principal, `--secondary` para navegação e
  `--secondary-soft` para superfícies e seleções. Manter o estilo de cada
  seção em `web/src/styles.css`.

## Busca, navegação e notícias

- A busca aceita nomes de municípios e locais citados em ocorrências
  publicadas. Em `bairro, cidade` ou `rua, cidade`, a parte depois da
  última vírgula restringe o município. O parâmetro `place` conserva o
  local selecionado ao trocar de ano ou mês. A cobertura continua sendo
  calculada para o município. A API aceita grafias sem acento e abreviações
  brasileiras como `Av.` e `R.`. A resposta conserva a grafia original.
- O cabeçalho tem uma barra de conta e uma navegação principal. Em telas
  menores, o menu abre pelo botão e fecha com Escape. Cada link tem uma
  rota própria, declarada em `web/nginx.conf`, e a página é composta em
  `web/src/site-sections.js`. Ao acrescentar páginas, atualizar o cabeçalho,
  a lista de rotas do servidor e o teste de acesso direto. As páginas de
  entrada e cadastro ainda dependem de uma entrega de autenticação.
- A página `/noticias` usa a edição nacional, com título sobre a foto de
  destaque e blocos cronológicos alternados de quatro e três matérias.
  Os links para matérias e campanhas abrem em nova aba. O endpoint com `all_regions=true`
  inclui publicações locais, além das nacionais. A faixa continua
  contextual.
- Publicar pelo [fluxo editorial de notícias](news-publishing.md).
  `web/src/news.js` mantém os links de curadoria usados como complemento.
  A faixa exibe até seis notícias, do mais recente ao mais antigo em cada
  âmbito, com prioridade para cidade, estado e país.
- Manter cartões de notícia em 3:2, rolagem horizontal e crédito visível
  para as fotos. Marcar fotos de banco de imagens como ilustrativas.
  Exibir um espaço de publicidade a cada duas notícias e dois espaços
  empilhados na coluna de ocorrências usando `AdSlot`.

## Regras de desenho do mapa

As orientações abaixo aplicam ao Onde Alaga os princípios de contraste,
hierarquia, densidade e legibilidade do
[guia de desenho de mapas da Mapbox](https://www.mapbox.com/insights/map-design-process).

- **Hierarquia:** os alagamentos são a camada principal. A base cartográfica
  dá contexto para localizar as ocorrências e tem saturação reduzida.
- **Contraste:** preservar o contorno dos pontos. Dar destaque à ocorrência
  selecionada por cor e tamanho e sincronizar a seleção com a lista.
- **Densidade:** manter o mapa legível no celular. Quando houver muitas
  ocorrências próximas no mesmo nível de zoom, validar agrupamento antes
  de ampliar a densidade de pontos e rótulos.
- **Legibilidade:** manter lista, legenda e explicações de cobertura em
  texto. Ocorrências sem geometria continuam consultáveis pela lista.
- **Interação:** a roda do mouse sobre o mapa controla o zoom. A rolagem
  de página continua disponível fora da área do mapa.
- O botão no canto superior direito abre o mapa de borda a borda e
  recolhe a coluna de ocorrências. O mesmo botão restaura a coluna.
  A barra inferior usa [Bootstrap Icons](https://icons.getbootstrap.com/)
  empacotados com o frontend e pode ser recolhida para o canto esquerdo.
- O seletor oferece **Mapa simplificado** com a base Alidade Smooth,
  configurada em `map-tiles-simple` no `web/index.html`. Para publicar,
  habilitar o domínio no Stadia Maps ou ajustar provedor e atribuição.
  Em caso de falha, a interface volta à base padrão.
- O seletor de camadas permite ocultar registros do sistema, relatos
  da comunidade e o limite visual da cobertura brasileira de forma
  independente. As camadas afetam os marcadores no mapa. O limite visual indica
  o alcance geográfico do projeto. A cobertura histórica das fontes
  continua no resumo da consulta por local e período.
- Aplicar um período atualiza as ocorrências e preserva o enquadramento
  atual. A listagem e o mapa consomem o contrato público em `/api/`.
- Um clique com o botão direito, ou `Shift+F10` com foco no mapa, abre
  ações para o ponto. Dentro do Brasil, o menu permite centralizar o
  mapa e copiar coordenadas. Fora da cobertura, a proposta de mapa abre
  `/sobre` com o assunto e o país selecionado, se identificado.
- A cobertura usa os limites aproximados do
  [Country Coder](https://github.com/rapideditor/country-coder). O
  frontend deixa em cinza as áreas fora do Brasil e restringe o atalho
  de anotação à cobertura brasileira. Quando houver envio de anotações,
  a API também deverá validar o ponto usando a base geográfica adotada.
- **Compartilhar mapa** copia o link com os filtros. **Enviar visão atual**
  inclui também o centro e o zoom, que são restaurados ao abrir o link.
  Em navegadores compatíveis, a segunda ação abre o menu de compartilhamento
  do dispositivo. Nos demais, oferece a cópia do link.

## Validar uma mudança

Na demonstração, abra o seletor de ano, navegue com o teclado, role até um
ano mais antigo, aplique mês e ano e recarregue a URL para conferir os
filtros. Na largura de celular, confira a abertura do menu sobre o mapa,
a legenda, a seleção dos marcadores e os estados de cobertura. O build
Docker executa `npm test` antes de empacotar os arquivos web.
