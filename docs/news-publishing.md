# Publicar notícias

O importador recebe lotes produzidos por um editor ou por um conector de
fonte. Cada entrada tem título, data, escopo geográfico e URL canônica.
O comando `--prepare` normaliza texto ou extrai parágrafos de um trecho
HTML da matéria, descartando navegação, anúncios marcados e outros
elementos auxiliares. A saída é um lote de texto e metadados para revisão.

Use `mode: "summary"` para um resumo editorial. Use `mode: "full"` com
`rights` para registrar a licença ou autorização de republicação antes
de importar o texto integral. O corpo fica em texto simples, com
parágrafos separados por linhas em branco. Toda matéria publicada
mostra a fonte e oferece um link para a publicação original.

## Preparar e revisar

Crie um arquivo `noticias.json` com uma lista. Este exemplo é fictício.

```json
[
  {
    "title": "Município atualiza seu relatório de chuvas",
    "source": "Fonte de exemplo",
    "date": "2026-11-25",
    "url": "https://example.org/noticias/relatorio-de-chuvas",
    "country": "BR",
    "state": "SP",
    "city": "São Paulo",
    "mode": "summary",
    "body": "Resumo escrito pela equipe editorial.",
    "stock_query": "flooded city street"
  }
]
```

Para matéria integral autorizada, envie `body` ou o trecho editorial
`article_html`, acompanhado de `rights`. A foto original pode vir em
`image` ou entre as `image_candidates`. Cada foto precisa de `url`,
`source_url`, `credit`, `rights`, `description` e `illustrative`.
Sem foto selecionada, a preparação pode consultar o Pexels se houver
`PEXELS_API_KEY`. `stock_query` ajusta a busca ilustrativa. Com
`GEMINI_API_KEY` e `--gemini-model`, o Gemini sugere uma candidata
com base no título e nas descrições. Confira se a foto corresponde ao
contexto da matéria, se o crédito está certo e se o uso está autorizado.

No PowerShell 7, suba a API e gere um arquivo para revisar.

```powershell
docker compose up -d --build api
Get-Content -Raw noticias.json |
  docker compose exec -T api .venv/bin/python -m app.publish_news --prepare |
  Set-Content -Encoding utf8 noticias-revisar.json
```

Para usar as integrações, disponibilize as chaves no ambiente do processo
e use as opções `-e PEXELS_API_KEY` e `-e GEMINI_API_KEY` na execução do
Compose. Passe `--gemini-model` seguido do identificador habilitado na
sua conta para ativar a seleção por IA. Mantenha chaves fora dos lotes.

## Publicar

Depois de revisar ou editar o lote preparado, publique no Postgres.

```powershell
Get-Content -Raw noticias-revisar.json |
  docker compose exec -T api .venv/bin/python -m app.publish_news --publish
```

O lote roda em uma transação. Reenviar a mesma URL atualiza a matéria
existente. Confira a página `/noticias` e a faixa na página do município.
Na seleção por escopo, informe país, subdivisão e cidade para uma notícia
local, país e subdivisão para notícia estadual ou apenas país para uma
notícia nacional.

A preparação opera sobre os lotes fornecidos. A coleta agendada de
matérias e os conectores para veículos específicos dependem da etapa de
ingestão das fontes. Os espaços de publicidade são reservados no layout.
