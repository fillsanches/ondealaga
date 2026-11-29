# ADR 0005 - Implantar frontend e API separadamente

## Status

Aceito.

## Decisão

- O frontend é um artefato estático. Em desenvolvimento, o serviço
  `web` serve páginas e arquivos pelo Nginx e encaminha `/api/` para
  `api`. Em produção, o roteamento pode ser configurado no proxy ou
  balanceador de entrada do ambiente. Os dois serviços têm imagens
  independentes.
- O frontend usa o contrato HTTP documentado em OpenAPI. O PostGIS é
  acessado pelos adaptadores de persistência da API e das ferramentas
  editoriais. O domínio e os casos de uso seguem o ADR 0003.
- Mudanças aditivas mantêm a compatibilidade durante implantações
  separadas. A API mantém os caminhos anteriores de consultas públicas
  como aliases, com `/api/` como contrato documentado. Mudanças
  incompatíveis terão estratégia de versão e transição.
- A ingestão automatizada deve executar fora do processo HTTP, conforme
  o ADR 0004. O executor usa os casos de uso editoriais e grava resultados
  pelo adaptador correspondente.

## Próximas entregas do núcleo

1. Fechar a entrada, revisão e publicação de relatos com origem,
   evidência e validação geográfica no servidor.
2. Automatizar as migrações em uma etapa própria de implantação. O
   Compose local aplica migrações na inicialização da API.
3. Medir consultas e volume cartográfico. Revisar paginação espacial
   e a fonte de tiles conforme o uso observado.
