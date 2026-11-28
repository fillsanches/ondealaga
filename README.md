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

O Compose aguarda o PostgreSQL com PostGIS, aplica as migrações pendentes
e inicia a API. Quando o comando termina com sucesso, a API está disponível
em `http://localhost:8000`, com `GET /healthz` retornando `{"status":"ok"}`.

Rode o mesmo comando após trocar de branch ou alterar a API, os comandos
internos ou as migrações. O código é copiado para a imagem durante o build,
e `docker compose exec` usa a versão que já está no contêiner em execução.
Se um comando novo retornar `No module named`, confira se o módulo está na
branch atual e reconstrua a API com o comando acima.

O banco usa um volume persistente e fica na rede interna do Compose. A
imagem do PostGIS é `linux/amd64`. Em máquinas ARM, o Docker precisa de
suporte à emulação dessa arquitetura.

## Consultar ocorrências publicadas

Em `http://localhost:8000/docs`, use `GET /localities/{locality_id}/occurrences`
com o ID de uma localidade cadastrada, `year` e, opcionalmente, `month`.
A resposta informa o intervalo inclusivo, a cobertura das fontes, o total
de ocorrências publicadas e até 50 itens por página por padrão. Use
`next_after_id` como `after_id` na próxima consulta. Cada item inclui
evidências e a localização em GeoJSON, quando cadastrada.

Uma consulta anual inclui registros sem mês conhecido. Um filtro mensal
inclui apenas ocorrências com aquele mês registrado. A cobertura pode ser
`full`, `partial` ou `unknown`. Um total zero com cobertura desconhecida
indica ausência de registros na base, sem confirmação de cobertura.

## Fluxo editorial local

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
