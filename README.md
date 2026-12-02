# Onde Alaga

## Mapa público e colaborativo para consultar o histórico de alagamentos no Brasil

O Onde Alaga é um projeto de código aberto para consultar o histórico de
alagamentos no Brasil antes de escolher onde morar. A proposta é reunir
ocorrências por local e período, com links para as fontes originais.

## Executar localmente

Requisitos: Docker com Compose.

```bash
docker compose up -d --build --wait
```

O Compose sobe o PostgreSQL com PostGIS, aplica as migrações pendentes e
inicia a API e o frontend. O site abre em `http://localhost:8000`.
A API pode ser acessada diretamente em `http://localhost:8001`, com
`GET /healthz` retornando `{"status":"ok"}`.

Rode o mesmo comando após trocar de branch ou alterar o código. O código
é copiado para as imagens durante o build,
e `docker compose exec` usa a versão que já está no contêiner em execução.
Se um comando novo retornar `No module named`, confira se o módulo está na
branch atual e reconstrua a API com o comando acima.

O banco usa um volume persistente e fica na rede interna do Compose. A
imagem do PostGIS é `linux/amd64`. Em máquinas ARM, o Docker precisa de
suporte à emulação dessa arquitetura.

### Login com Google

Para habilitar `/entrar` e `/cadastrar`, siga o
[guia de autenticação](docs/authentication.md). O site e o mapa continuam
disponíveis sem login.

### Países habilitados na busca

A configuração inicial busca no Brasil. Para habilitar vários países,
defina estas variáveis no `.env` usado pelo Docker Compose.

```dotenv
SEARCH_PRIMARY_COUNTRY=BR
SEARCH_COUNTRIES=BR,US,ES
```

Use `SEARCH_COUNTRIES=ALL` para habilitar todos os perfis disponíveis.
Para uma instalação com um único país, informe o país em
`SEARCH_PRIMARY_COUNTRY` e deixe `SEARCH_COUNTRIES` vazio.
A configuração se aplica à busca de municípios e endereços.
O mapa e o conteúdo da implantação Onde Alaga continuam brasileiros.
Após editar o `.env`, execute `docker compose up -d --wait api`.

## Usar o mapa

Consulte o [guia do frontend](docs/frontend-guide.md) para reutilizar os
componentes, os filtros e os padrões do mapa.

Depois de subir o Compose, abra `http://localhost:8000` e busque pelo nome
de um município cadastrado. O resultado abre uma página com mapa, filtros
por ano, mês ou intervalo, cobertura das fontes e evidências. O endereço
conserva os filtros e pode ser compartilhado. Ocorrências sem coordenadas
permanecem disponíveis na lista.

Em um banco vazio, abra `http://localhost:8000/demo`. A demonstração usa
dados fictícios e não grava nada no banco. Selecione fevereiro de 2026
para ver zero ocorrências com cobertura total, março para ver registros,
ou abril para ver um período sem cobertura conhecida.

O frontend usa React e Leaflet. O build da imagem web roda os testes
JavaScript. O Nginx serve os arquivos estáticos e encaminha as chamadas
`/api/` ao serviço FastAPI. A base
cartográfica usa os tiles do OpenStreetMap no ambiente de desenvolvimento,
com atribuição no mapa. O endereço do provedor está na configuração
`map-tiles` de `web/index.html`. Avalie a capacidade e os termos do provedor
antes de operar o mapa em escala nacional. Consulte a
[decisão de arquitetura](docs/adr/0005-deploy-web-and-api-separately.md).

## Importar municípios e ocorrências por região

Suba a aplicação com `docker compose up -d --build --wait`. No PowerShell,
importe primeiro o catálogo oficial do Sudeste:

```powershell
docker compose exec api uv run --locked --no-dev python -m app.import_regional_data ibge --region sudeste
```

Em [localhost:8000/pesquisar](http://localhost:8000/pesquisar), procure
Maricá, São Paulo ou Belo Horizonte e abra o resultado. O catálogo já pode
ser consultado, mesmo antes de publicar ocorrências. Repetir o comando
atualiza nome e UF pelo código IBGE, preservando o município e seu ID.

Acompanhe as cargas pelo histórico da [fila editorial](docs/editorial-review.md)
ou pelo subcomando `runs` do importador.

Use o CSV do Atlas Digital de Desastres para carregar ocorrências
municipais. Comece por Maricá (`3302700`):

```powershell
docker compose exec api uv run --locked --no-dev python -m app.import_regional_data atlas --region sudeste --municipality 3302700 --dry-run
docker compose exec api uv run --locked --no-dev python -m app.import_regional_data atlas --region sudeste --municipality 3302700
```

Sem `--municipality`, o comando seleciona a região inteira. O catálogo
aceita também `norte`, `nordeste`, `sul` e `centro-oeste`. Use o histórico
oficial e o volume de dados por município para planejar as próximas ondas
de importação. O total de registros depende de cobertura e notificações e
não mede sozinho a chance de alagamento.

O Atlas fornece alagamentos, inundações e enxurradas. Cada proposta guarda
a data do evento e o protocolo S2iD no detalhe editorial. Registros
municipais sem ponto conhecido aparecem na lista da cidade após a
aprovação. A importação não presume cobertura ou local exato.

O extrator Gemini é opcional. Ele recebe o texto UTF-8 de uma publicação
pública e sua URL, resolve o município pelo IBGE e exige um trecho literal
como evidência. A chave fica na variável `GEMINI_API_KEY` do PowerShell,
e o modelo pode ser trocado por `--model`. O padrão é
`gemini-3.1-flash-lite`. Substitua a URL e o nome da fonte abaixo pelos
dados da publicação:

```powershell
docker compose cp ./relato.txt api:/tmp/relato.txt
docker compose exec -e GEMINI_API_KEY api uv run --locked --no-dev python -m app.import_regional_data gemini --region sudeste --municipality 3302700 --file /tmp/relato.txt --source "Nome da fonte" --url "https://exemplo.org/publicacao" --dry-run
```

O modo `--dry-run` consulta a fonte e pode consumir a API Gemini. Se o
resultado for adequado, repita sem essa opção. Em caso de indisponibilidade
da API do IBGE ou do download oficial do Atlas, os comandos `ibge` e
`atlas` aceitam `--file` com o JSON ou CSV salvo, após copiá-lo para o
contêiner. Examine as propostas com `app.inspect_proposals` e use
`app.review_proposal` para aprovar cada publicação. Veja os exemplos
de revisão deste README.

Fontes: [API de Localidades do IBGE](https://servicodados.ibge.gov.br/api/docs/localidades)
e [Atlas Digital de Desastres](https://atlasdigital.mdr.gov.br/paginas/downloads.xhtml).


## Consultar ocorrências publicadas

Em `http://localhost:8001/docs`, use `GET /api/localities/{locality_id}/occurrences`
com o ID de uma localidade cadastrada, `year` e, opcionalmente, `month`.
Para um intervalo, adicione `end_year` e, se necessário, `end_month`.
A resposta informa o intervalo inclusivo, a cobertura das fontes, o total
de ocorrências publicadas e até 50 itens por página por padrão. Use
`next_after_id` como `after_id` na próxima consulta. Cada item inclui
evidências e a localização em GeoJSON, quando cadastrada. O campo
`origin` identifica registros do sistema (`system`) e relatos da
comunidade (`community`). Na entrada editorial, use
`app.submit_proposal --origin community` para relatos recebidos da
comunidade.

Uma consulta anual inclui registros sem mês conhecido. Um filtro mensal
inclui apenas ocorrências com aquele mês registrado. Em intervalos, uma
ocorrência sem mês entra quando o filtro abrange todo o ano da ocorrência.
A cobertura pode ser `full`, `partial` ou `unknown`. Um total zero com
cobertura desconhecida indica ausência de registros na base, sem
confirmação de cobertura.

`latest_published_at` informa a última entrada com data de publicação
conhecida no recorte consultado, incluindo registros fora da página
atual. Para agrupamentos, consulte
`GET /api/occurrence-summary?country=BR&year=2026`. Adicione
`subdivision=SP` para totais por município dentro do estado. A consulta
aceita os mesmos filtros de período e retorna grupos com ocorrências
publicadas.

## Fluxo editorial local

O [guia de publicação de notícias](docs/news-publishing.md) descreve
como preparar, revisar e publicar matérias no catálogo e na página
`/noticias`.

### Checagem técnica

```bash
docker compose run --rm checks
```

O comando valida o código, as migrações e os testes. O cenário editorial
cadastra dados fictícios no banco de testes, envia uma proposta, consulta a
fila, aprova o item e confere a evidência publicada. Os dados do cenário
são revertidos ao final da execução. Use esse comando antes do PR e no CI.

### Revisar e publicar pela fila

Depois de subir ou reconstruir a API, execute no terminal interativo:

```bash
docker compose exec api .venv/bin/python -m app.publication_queue --reviewer operador-local
```

O comando lista até 50 propostas pendentes por página (`--after-id` permite
continuar pelo último ID). Selecione uma proposta, confira a data, o local
e as evidências, informe a justificativa e confirme com `s` ou `sim`.
Pressionar Enter ou responder `n` na confirmação mantém a proposta pendente.
Use a rejeição explícita abaixo para registrar uma decisão de rejeitar.
O comando de publicação opera no banco da API em execução. Ele pode ser
usado a qualquer momento e não executa a suíte de testes.

Acrescente `--help` ao final de um comando de módulo para ver suas opções
sem consultar o banco.

### Enviar uma proposta para revisão

Com o Compose em execução, use o comando interno abaixo com os IDs de uma
localidade e de uma fonte já cadastradas no banco de desenvolvimento:

```bash
docker compose exec api .venv/bin/python -m app.submit_proposal --locality-id 1 --event-type flood --year 2026 --month 3 --evidence 1 https://example.org/boletim
```

Informe apenas os componentes de data conhecidos. A opção `--evidence`
pode ser omitida ou repetida para acrescentar evidências. O comando salva
a proposta como pendente e imprime seu identificador.

### Consultar propostas pendentes

Liste até 50 propostas pendentes em ordem de ID:

```bash
docker compose exec api .venv/bin/python -m app.inspect_proposals
```

Uma fila vazia retorna `[]`. Se houver mais propostas, use `--after-id`
com o último ID exibido. Para examinar uma proposta, suas evidências e uma
eventual decisão, use o ID exibido na fila:

```bash
docker compose exec api .venv/bin/python -m app.inspect_proposals --proposal-id 1
```

### Registrar uma decisão editorial

Use o identificador da proposta e o seu identificador de revisor no
comando interno:

```bash
docker compose exec api .venv/bin/python -m app.review_proposal --proposal-id 1 --outcome approve --reviewer operador-local --reason "O boletim confirma a ocorrência."
```

Para rejeitar, use `--outcome reject` e informe a justificativa. A aprovação
exige evidência e cria uma ocorrência com os dados e as fontes da proposta.
As duas decisões registram revisor, justificativa e horário. O comando
usa o acesso ao contêiner para operação interna e registra o identificador
informado pelo operador.

## Contribuir

Abra uma issue para relatar um problema, sugerir uma melhoria ou indicar
uma fonte de dados. Para mudanças no código, envie um pull request e
vincule a issue correspondente, quando houver.

Antes de enviar um pull request, rode as verificações na raiz do projeto:

```bash
docker compose run --rm checks
```

O comando inicia um PostGIS separado, verifica lint e formatação, aplica
as migrações pendentes, confirma que o esquema está na revisão mais recente
e roda os testes. Basta ter o Docker em execução, mesmo em um clone novo.
O banco de verificações pode ser reutilizado enquanto estiver ativo. Seus
dados temporários são descartados ao parar `docker compose stop checks-db`.
O GitHub Actions usa a mesma rotina com um banco novo e também valida a
subida da API.

## Licença

O código é distribuído sob a [licença MIT](LICENSE). Os dados de terceiros
seguem as condições de uso das respectivas fontes.
