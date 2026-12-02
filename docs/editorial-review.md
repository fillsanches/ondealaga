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

## Revisar

Abra a proposta, confira a evidência e confirme a decisão. Registros com
localização apenas municipal aparecem na lista pública da cidade. A
revisão também pode ser feita pelo CLI, conforme o README.
