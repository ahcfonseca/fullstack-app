# Setup — lição 0

A API usa Express 5, TypeScript e PostgreSQL. Os testes da lição 1 usarão Supertest.

Pré-requisitos: Node.js 24 LTS, npm e Docker Desktop com Compose.

As dependências estão em `api/package-lock.json` e `web/package-lock.json`.
Para reinstalar, execute `npm.cmd ci` em cada pasta.

## Iniciar

Depois de instalar e iniciar o Docker Desktop, na raiz:

```powershell
docker compose up -d
```

Em dois terminais separados, partindo da raiz:

```powershell
cd api
npm.cmd run dev
```

```powershell
cd web
npm.cmd run dev
```

API: http://127.0.0.1:3001/health

Frontend: http://127.0.0.1:3000

## Verificar

Antes de executar, preveja a resposta de `/health` e se ela depende do banco.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/health
cd api
npm.cmd run check
```

Na pasta `api`, execute `npm.cmd test` para rodar a suíte completa. O ponto de
entrada é `src/test/index.test.ts`, que carrega os testes dos módulos, de
configuração, migrations e infraestrutura HTTP. Os grupos executam em sequência
e cada um prepara novamente os dados de `b2b_test` com `src/test/setup.ts`.
O helper de login está em `src/test/helpers.ts`. Os testes E2E continuam em
`web/tests/e2e` e são executados na pasta `web` com `npm.cmd run test:e2e`.

`api/.env` contém apenas a conexão local e é ignorado pelo Git.
Use `api/.env.example` como modelo caso precise recriá-lo.

## Organização da API após as extrações

```text
api/src/
  app.ts                 # Composição dos middlewares e módulos
  server.ts              # Inicialização e encerramento do servidor local
  config/env.ts          # Validação das variáveis de ambiente
  database/              # Pool de conexões, executor de migrations e testes
  middleware/            # Sessão, chave interna, headers, logs e erros
  modules/
    auth/                # Login, logout, sessões, senhas e limitadores
    health/              # Health e readiness
    orders/              # Pedidos, transações e idempotência
    payments/            # Processamento e simulador de pagamentos
    products/            # Catálogo, cadastro e ajuste de estoque
    users/               # Perfil do usuário autenticado
  test/                  # Entrada da suíte, fixtures e helpers compartilhados
```

Os módulos usam routers, controllers, services, repositories e schemas conforme
a responsabilidade concreta. Consultas simples não exigem um service adicional.
As operações transacionais de pedidos e pagamentos recebem o mesmo `PoolClient`
do início ao fim; o service mantém `BEGIN`, `COMMIT`, `ROLLBACK` e a liberação da
conexão. Os controllers traduzem resultados e erros para o contrato HTTP.

A entrada da Vercel permanece em `api/server.ts`. Os comandos de migrations e
seeds continuam na raiz de `api/src`; a extração não altera seus comandos nem
executa alterações no banco automaticamente.
