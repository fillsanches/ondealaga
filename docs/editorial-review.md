# Revisão editorial

A fila fica em `/editorial`. Ela mostra propostas pendentes, o trecho
extraído ou o protocolo do Atlas e o link da fonte original. A aprovação
publica a ocorrência, a rejeição registra o resultado, e ambas exigem
justificativa. O serviço registra o ID da conta que decidiu.

## Conceder acesso

1. Configure o [login com Google](authentication.md).
2. Entre no site e localize o ID exibido na página **Minha conta**.
3. Em um terminal com acesso administrativo ao Compose, informe esse ID
   no lugar de `123`.

```powershell
docker compose exec api uv run --locked --no-dev python -m app.editorial_access grant 123
```

Atualize a página **Minha conta** para abrir a fila. Para retirar o acesso,
rode o mesmo comando com `revoke`. A permissão é consultada a cada
requisição editorial, inclusive para sessões já abertas.

## Acompanhar importações

O painel em `/editorial` permite enfileirar IBGE por região ou Atlas
por região com código IBGE opcional. Para processar a fila em um serviço
separado, inicie o executor.

```powershell
docker compose --profile ingestion up -d --build ingestion
```

Solicitações iguais que ainda aguardam na fila reutilizam o mesmo ID.
O painel mostra as últimas 50 execuções. As contagens distinguem propostas
criadas, repetidas, sem município cadastrado e linhas inválidas. Cada
execução registra o recorte, horários e, em caso de sucesso, o SHA-256
da entrada. A prévia com `--dry-run` fica fora do histórico.

```powershell
docker compose exec api uv run --locked --no-dev python -m app.import_regional_data runs
```

Uma interrupção abrupta do processo pode deixar uma execução em andamento
no histórico. O comando de importação pode ser repetido para processar o
mesmo recorte, com deduplicação pela identidade de origem.

## Revisar

Abra a proposta, confira a evidência e confirme a decisão. Para relatos
da comunidade, a fila privada mostra também a descrição e o alcance
informados. A publicação segue o mesmo requisito de evidência. Registros com
localização apenas municipal aparecem na lista pública da cidade. A
revisão também pode ser feita pelo CLI, conforme o README.
