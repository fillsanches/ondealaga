# Autenticação

O site usa OpenID Connect com Google no fluxo de código de autorização.
O primeiro acesso cria uma conta e os seguintes reutilizam a mesma conta.
A API usa Authlib para validar a resposta do provedor e armazena apenas o
identificador estável emitido pelo Google para vincular a conta. O escopo
`openid` basta. Esta integração dispensa email, senha e tokens do
provedor no banco do Onde Alaga.

A sessão usa um cookie HttpOnly e SameSite=Lax, com Secure em HTTPS.
O PostgreSQL guarda o hash do identificador da sessão e o vencimento
de oito horas. Sair invalida a sessão no servidor e limpa o cookie.
O logout recebe apenas POST com a origem configurada para o site.
No login, a aplicação gera uma nova sessão e invalida a anterior
daquele navegador.

## Configurar em desenvolvimento

1. No Google Cloud, configure a tela de consentimento e crie um cliente
   OAuth do tipo aplicativo da Web. Enquanto o app estiver em teste,
   inclua sua conta Google entre os usuários de teste, se aplicável.
2. Cadastre exatamente esta URI de redirecionamento no cliente.
   `http://localhost:8000/api/auth/google/callback`
3. Adicione as variáveis abaixo ao `.env` local. A chave do Gemini e as
   credenciais OAuth servem a integrações diferentes.

```dotenv
AUTH_PUBLIC_ORIGIN=http://localhost:8000
AUTH_GOOGLE_CLIENT_ID=
AUTH_GOOGLE_CLIENT_SECRET=
AUTH_STATE_SECRET=
```

Para gerar `AUTH_STATE_SECRET`, execute no PowerShell com Docker ativo.

```powershell
docker compose exec api .venv/bin/python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Mantenha os valores no `.env` local e preserve as demais variáveis do
arquivo. Suba o projeto com `docker compose up -d --build --wait` e
acesse `http://localhost:8000/entrar` pelo mesmo hostname configurado.
As páginas públicas continuam disponíveis quando todas as variáveis
de autenticação estão vazias. Uma configuração parcial impede que a
API inicie e deve ser preenchida ou removida por completo.

## Produção

Configure `AUTH_PUBLIC_ORIGIN` com a origem HTTPS do site, use um
cliente OAuth separado, cadastre a URI de callback correspondente e
injete os segredos no serviço da API pelo gerenciador de segredos da
implantação. O frontend e a API podem ter implantações independentes,
com `/api/` encaminhado na mesma origem pública. Configure o proxy e a
API para evitar logs de acesso com a query string do callback OAuth.

O login estabelece a identidade da conta para as próximas entregas.
Permissões de administrador e sincronização de preferências têm
implementações próprias no backlog.
