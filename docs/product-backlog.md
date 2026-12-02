# Backlog de produto

## Plataforma de mapas e idiomas

O Onde Alaga é a implantação brasileira voltada a alagamentos de uma
plataforma de mapas que poderá atender outros serviços. Preservar no
núcleo as capacidades de consulta territorial, visualização, filtros,
camadas e evidências. Manter cada serviço responsável por sua taxonomia,
formulários, regras de publicação e textos. Extrair configurações comuns
conforme uma segunda implantação demonstrar o que precisa variar.

**M3:** a interface usa inglês como idioma padrão quando a implantação não
define um idioma. O Onde Alaga configura português do Brasil e permite
alternar entre os dois. Nomes próprios, dados da consulta e textos das
fontes preservam a grafia ou o idioma de origem.

## Dados de exemplo opcionais

A rota `/demo` oferece uma amostra fictícia isolada das ocorrências
publicadas. A visita a essa página dispensa instalação e usa dados locais
do frontend.

Na entrega de administração, permitir que o administrador instale ou pule
os exemplos no primeiro acesso e possa instalar ou remover o lote depois.
Registrar um identificador de lote em cada registro de exemplo para
permitir limpeza transacional com prévia dos itens afetados. Repetir uma
instalação deve reutilizar o mesmo lote. A remoção deve preservar as
ocorrências, fontes e evidências reais, inclusive quando uma referência
for compartilhada com um exemplo. As consultas públicas e a ingestão
devem distinguir registros de exemplo de registros operacionais.

## Consulta de ocorrências e histórico no mapa

Na home, tentar identificar a cidade. Se houver apenas o estado, abrir o
mapa da capital. Se nenhum dos dois estiver disponível, abrir o mapa do
Brasil. Manter a busca manual por cidade disponível em todos os níveis.

- **Brasil:** exibir o total de ocorrências registradas por estado.
- **Estado:** exibir o total por cidade.
- **Cidade:** exibir totais por área ou agrupamento de pontos. Ao aproximar,
  mostrar as ocorrências com data, evidências e precisão geográfica.
  Registros sem posição detalhada entram no total e ficam acessíveis em lista.

Abrir no ano atual e manter o filtro de ano ou mês ao mudar de nível. Contar
ocorrências verificadas pela data do evento, uma vez por ocorrência, mesmo
quando sustentadas por várias fontes ou relatos. Se só o ano for conhecido,
contar no ano e informar que o mês é desconhecido.

Exibir a cobertura conhecida das fontes no período. Distinguir entre
período sem cobertura conhecida, período parcialmente coberto e período
coberto sem ocorrências encontradas nas fontes consultadas. Exibir a data
de referência quando a consulta do período corrente usar apenas os dias
já transcorridos.

Oferecer uma camada de áreas com histórico, com a última ocorrência
registrada. Uma ocorrência continua disponível nessa camada nos anos
seguintes e entra apenas no total do período em que ocorreu. Relatos sobre
obras ou mudanças de condição podem gerar uma atualização datada e com
fonte após revisão, preservando o evento original.

Exibir mapas técnicos de perigo ou risco em camada própria, quando
disponíveis, com órgão, data e legenda. Exibir probabilidades somente quando
houver estudo aplicável ao local e ao fenômeno, com cenário, período e fonte.

**Entrega:** registrar cobertura no M1 e aplicar essas regras de navegação
e exibição no M3.

O M3 já tem consulta municipal, filtros de período e totais por estado
e município em `/api/occurrence-summary`. A navegação por lista em
`/pesquisar#territorio` conecta esses níveis e mantém o período ao
abrir o mapa municipal. O mapa nacional associa os totais às 27 UFs
pela malha simplificada do IBGE. Ao clicar em uma UF no mapa, a busca
abre com a capital e mantém o período selecionado. Os países vizinhos
aparecem em cinza claro e ficam desativados. Sem a malha, a navegação
por lista
continua disponível. UF sem registro publicado aparece com zero no
período, sem inferência sobre a cobertura das fontes.

**Backlog pós-M3:** desenhar as geometrias municipais na visão estadual
e os totais por área na visão municipal. Avaliar a distribuição de uma
cópia versionada da malha para reduzir a dependência externa.

## Preferências de interface e conta

Sem conta, guardar no navegador apenas escolhas explícitas, uma chave por
preferência. Hoje isso inclui a seção de notícias, a expansão do mapa,
a barra de ferramentas e a visibilidade das camadas. Filtros e links de
visão compartilhada continuam na URL.

Com autenticação disponível, guardar as preferências no banco, vinculadas
ao identificador da sessão autenticada. No login, enviar somente as
chaves alteradas enquanto anônimo. Essas escolhas substituem os valores
das mesmas chaves na conta. As demais preferências da conta permanecem.
Aplicar o lote em uma transação e limpar a fila local só depois da
confirmação. Usar um identificador de lote por conta para tornar
idempotente uma repetição da requisição.

Após o login, salvar só a chave que mudou. Carregar a versão mais recente
da conta ao iniciar a sessão e manter o cache de conta separado do
armazenamento anônimo. Ao sair, descartar o cache autenticado da interface.
Implementar a integração com o login do fluxo de colaboração.

## Relatos de alagamento enviados pela comunidade

A página do município oferece envio com conta autenticada. Cada relato
entra como proposta pendente, com descrição para revisão, data na precisão
conhecida, alcance e link opcional. A mesma tentativa pode ser reenviada
sem duplicar o relato. A aprovação conserva o requisito de evidência.

Permitir o envio manual por usuários, com cidade, data na precisão conhecida,
descrição e alcance informado. Aceitar número de endereço, trecho da rua, rua
com trecho desconhecido ou rua inteira explicitamente indicada. Mostrar a
precisão disponível e exigir revisão antes de representar toda a extensão
de uma rua como atingida. Conservar a referência textual se a posição
espacial ainda não puder ser validada.

Aceitar fotos, vídeos, boletins e links como evidência opcional. Remover
metadados dos arquivos publicados e permitir ocultar rostos e placas.
Após triagem, apresentar na camada comunitária os apontamentos sem
comprovação, os relatos com evidência aguardando análise e os casos em
revisão. Exibir ocorrências verificadas após decisão editorial registrada.
Se vários relatos descreverem o mesmo evento, vincular as contribuições a
uma única ocorrência e preservar as evidências e a autoria de cada relato.

**Entrega:** aproveitar a revisão editorial do M2. Iniciar a colaboração
no M7 com formulário, evidências, triagem e publicação.

## Confirmações, contestações e reputação

Permitir confirmar ou contestar um relato, com um voto editável por conta
e por relato. Pedir motivo para contestar e aceitar comentários ou novas
evidências. Uma contestação fundamentada pode reabrir a revisão. Registrar
as decisões editoriais e os motivos para que possam ser consultados.

Usar a pontuação interna para priorizar a revisão. Dar prioridade a
evidências que sustentem local e data e a confirmações independentes.
Tratar anexos repetidos como uma única evidência e dar peso limitado à
reputação do autor. A reputação cresce com contribuições avaliadas como
úteis, como correções, evidências e identificação de duplicidades. Um
usuário novo pode ter seu relato verificado se houver evidência suficiente.
Exibir os motivos da verificação, mantendo a decisão editorial como
requisito para incluir uma ocorrência nos totais históricos.

**Entrega:** adicionar votos, comentários e reputação no M7 depois de
validar o fluxo básico de envio. Usar o M8 para ampliar o fluxo de denúncia
de erros e acompanhamento das correções.

## Coleta de dados de alagamento com revisão humana

Permitir que um operador autorizado execute uma coleta na hora, agende uma
execução única ou configure uma recorrência. Cada configuração guarda fuso
horário, conjunto de cidades, fontes, período pesquisado e modo de
processamento. O operador pode pausar um agendamento recorrente.

O operador escolhe fontes do catálogo do Onde Alaga ou cadastra referências
próprias para as quais tem permissão de acesso. A coleta pode usar API
pública, API com autenticação ou leitura automatizada de páginas autorizadas.
Para descobrir fontes, o operador pode configurar uma consulta como
`onde alaga em {cidade}`. Cada localidade cadastrada gera uma consulta com
nome, divisão administrativa e país quando necessário para desambiguação.
Os resultados da busca passam pelo mesmo controle de fontes antes da coleta.

Oferecer dois modos: guardar o resultado bruto temporariamente para inspeção
ou encaminhá-lo ao provedor de IA selecionado. No modo com IA, preservar a
referência ao material original para revisão. A extração propõe ocorrências
com localidade, tipo, data e precisão geográfica conhecidas, acompanhadas de
URL e trecho de evidência. Campos desconhecidos ficam vazios. Propor cobertura
somente quando a referência documentar o intervalo consultado.

O painel já enfileira as fontes oficiais IBGE e Atlas por recorte. Um
executor opcional separado da API processa os pedidos. O histórico mostra
o horário de início, o recorte,
o estado e as contagens das importações manuais. Para as etapas futuras,
exibir o andamento e o resultado da execução: horário, etapa, fontes
processadas, candidatos, falhas por fonte e consumo estimado de IA quando
disponível. Permitir reprocessar uma etapa com o bruto ainda disponível e
interromper o trabalho pendente, preservando os resultados já concluídos.

A fila privada em `/editorial` permite examinar evidências e registrar
uma aprovação ou rejeição individual com justificativa. O acesso é
concedido a uma conta e validado pelo servidor a cada requisição.

Na revisão, mostrar a proposta ao lado da evidência. O revisor autorizado
pode corrigir, rejeitar, vincular a uma ocorrência existente ou aprovar
individualmente ou em lote. A aprovação em lote mostra o conjunto selecionado,
valida cada item e informa os aprovados e os que exigem revisão. Registrar
quem decidiu, quando, a origem do material e o motivo da decisão. Apenas a
aprovação editorial pode inserir ou atualizar ocorrências públicas.

**Entrega:** no M6, começar com uma fonte estruturada, execução manual,
extração com Gemini e a revisão editorial do M2. Depois, adicionar
agendamentos, outros conectores e revisão em lote. Avaliar RAG no M11 a
partir das falhas observadas na extração. A [proposta de arquitetura da
coleta](adr/0004-design-reviewed-ingestion.md) detalha as responsabilidades.

## Banners para financiar a operação

Reservar espaços no layout para banners publicitários. A receita desses
espaços deve ajudar a cobrir os custos de hospedagem e operação do Onde
Alaga. A publicidade deve ser identificável e preservar o acesso à busca,
ao mapa e às fontes, inclusive no celular.

Os anúncios serão exibidos por cidade. A seleção usa a localidade da
página consultada: um anúncio de Maricá aparece na página de Maricá,
independentemente de onde a pessoa estiver.

**Retomar:** no M3, ao desenhar o frontend, para definir os espaços. A
veiculação pode entrar depois da beta pública, no M5 ou em etapa posterior.

## Nuvem de cidades mais visitadas

Exibir uma nuvem de tags com cerca de 100 cidades mais visitadas na faixa
inferior da área principal da home, entre os atalhos de busca e o resumo
por estado. O tamanho de cada nome representa o total de visitas à página
da cidade no período exibido. Cada nome leva à página correspondente.
Em telas estreitas, mostrar uma seleção inicial e oferecer acesso à lista
completa. A lista com os mesmos totais permite consultar os valores sem
depender do tamanho do texto.

**Retomar:** depois que a medição de visitas estiver funcionando e houver
dados suficientes para comparar as páginas das cidades.

## Estatísticas públicas de visitação

Disponibilizar uma página com números agregados de visitação do portal e
por página de cidade. Exibir o período, a data de atualização e como a
métrica é calculada. A contagem é atribuída à página consultada, de modo
que uma visita à página de Maricá conte para Maricá, independentemente da
localização da pessoa. Publicar apenas totais agregados.

**Retomar:** após o M5, quando pudermos validar a coleta e a qualidade dos
dados da beta. As estatísticas serão a base da nuvem de cidades.

## Páginas públicas e leitura do mapa

### 11. Como agir em caso de alagamento

Reescrever `/como-agir` em blocos curtos por situação: alerta e proteção
em casa, pessoas ilhadas e riscos no trânsito. Conferir a versão enxuta
item por item com a [Defesa Civil do Paraná](https://www.defesacivil.pr.gov.br/Pagina/Alagamento).
Preservar os avisos vitais, as condições de segurança e o que fazer
quando a pessoa não consegue sair do veículo. Deixar a fonte completa
visível na página.

**Prioridade:** conteúdo essencial antes da beta pública.

### 12. Telefones úteis

Em `/telefones-uteis`, priorizar os números de emergência com ação
`tel:` e explicar quando acionar cada serviço: Bombeiros (193) para
resgate, Defesa Civil (199) para risco ou desastre e SAMU (192) para
urgência médica. Conferir os contatos na [referência oficial](https://www.gov.br/mcom/pt-br/noticias/2026/setembro/emergencia-voce-sabe-para-quem-ligar-quando-precisa-de-ajuda/).
Orientar a anotar em papel os contatos de pessoas de confiança, como
familiares, vizinhos e quem pode oferecer abrigo, para consultar se o
celular estiver indisponível.

**Prioridade:** conteúdo essencial antes da beta pública.

### 13. Notícias em formato de jornal

Organizar `/noticias` com uma matéria principal, chamadas secundárias e
uma lista cronológica das publicações. Usar a hierarquia da seção
[Meio Ambiente da Agência Brasil](https://agenciabrasil.ebc.com.br/meio-ambiente)
como referência para um layout próprio e responsivo. Exibir título,
foto quando disponível, data, local e fonte. Usar o
[fluxo editorial de notícias](news-publishing.md) para publicar e creditar
imagens.

### 14. Feed de campanhas de ajuda

Levantar várias campanhas publicadas na internet e conferir o organizador,
a relação com o alagamento, o link oficial, a autorização da imagem e o
prazo quando informado. Ordenar por data de publicação, com as mais
recentes primeiro. Exibir uma campanha por linha com nome, descrição,
cidade/UF, foto à direita, prazo de encerramento quando disponível e
link para a página original. Em telas estreitas, empilhar a imagem e o
texto. Marcar campanhas encerradas e retirar a chamada para contribuir.

### 15. Sobre o Onde Alaga

Em `/sobre`, apresentar como o mapa é feito, de onde vêm os dados, como
consultar as fontes de cada ocorrência e o que significa a cobertura.
Contar que o projeto surgiu após a inundação da casa da mãe do fundador,
em Maricá (RJ), em 2015, quando ela perdeu muitos pertences. Explicar
que o histórico ajuda as pessoas a decidir onde morar, a se preparar
melhor para viver em locais sujeitos a alagamentos e a cobrar melhorias
do poder público. Deixar claro que a plataforma não classifica áreas
como impróprias para moradia.

### 16. Estilo de mapa simplificado

Adicionar um controle para alternar entre base padrão e simplificada.
Reduzir ícones de pontos de interesse e rótulos secundários, mantendo
referências necessárias para orientação. Preservar zoom, posição,
filtros, ocorrências, legenda e atribuição ao alternar estilos. Reusar
o seletor de camadas para controlar os marcadores do Onde Alaga.

O raster padrão do OpenStreetMap já traz os símbolos desenhados na imagem.
Avaliar uma segunda base raster com menos rótulos para manter o Leaflet.
Para controle por categoria, avaliar uma base vetorial derivada do
OpenStreetMap com camadas de símbolos configuráveis. Conferir as
[políticas de uso](https://operations.osmfoundation.org/policies/tiles/)
e a [visibilidade de camadas do MapLibre](https://maplibre.org/maplibre-style-spec/layers/).

### 17. Destacar a busca sem resultados

Dar ao aviso “Nenhum dado cadastrado corresponde à busca.” uma altura
mínima de cerca de três vezes a altura atual. Exibir um ícone informativo
ao lado da mensagem e manter o texto legível em telas pequenas, sem
cortar linhas. Preservar o anúncio do resultado para leitores de tela.

**Prioridade:** junto à validação da busca no M3.

## Sprint final de acabamento visual

**Dependência:** validar a importação, a revisão e a consulta pública por
cidade antes de iniciar esta sprint.

- Animar lentamente as letras de «Onde já alagou?» na home, como se
  flutuassem sobre a água. Preservar a legibilidade, oferecer pausa para
  movimento contínuo e usar a versão estática com `prefers-reduced-motion`.
- Adicionar ao banner da home um radar giratório inspirado em
  [Blue Radar, de Elizabeth Mirror](https://lottiefiles.com/free-animation/blue-radar-iCaDqn11ef).
  Revelar cada exemplo ao passar o mouse, focar pelo teclado ou tocar em
  um ponto. Usar o rótulo «Exemplos de fontes e contribuições» para indicar
  que os pontos são demonstrativos. Permitir pausar e oferecer versão
  estática com `prefers-reduced-motion`. Se for reutilizar a animação,
  registrar o crédito e as condições da licença junto ao arquivo.

  Os pontos comunitários ilustram três relatos fictícios.

  - xa587 — «Alagou aqui em Salvador».
  - tp333 — «Alagou aqui em São Paulo».
  - yz100 — «Alagou aqui no Rio».

  Os pontos institucionais mostram dados coletados da Defesa Civil,
  dados coletados da prefeitura e dados coletados de uma API.

## Sprint futura Interessante

**Dependência:** concluir a etapa de dados e validar a experiência de
consulta por cidade.

- Exibir «N usuários online» centralizado na parte inferior do banner,
  somente se houver ao menos outra pessoa com presença ativa e opt-in.
  Ao clicar, abrir uma lista com pseudônimo aleatório, cidade/UF quando
  compartilhada voluntariamente e tempo de presença. A pessoa pode
  convidar outra para um chat privado sobre alagamentos na cidade.
  Prever aceite do convite, bloqueio, denúncia, limites contra spam,
  expiração da presença e retenção curta de mensagens. A lista não
  expõe nome da conta, endereço, IP ou localização precisa.
- Mostrar no rodapé a contagem anual de visitantes com link para a página
  de estatísticas por mês. Se o destaque usar «Visitante nº X», primeiro
  definir como atribuir um ordinal local sem rastrear pessoas entre sites.
  Excluir tráfego automatizado quando identificável e explicar o que
  é contado. Reutilizar o mesmo agregado na nuvem de cidades.
