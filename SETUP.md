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

## Recursos da lição 9

A migration `011_ecommerce_expansion.sql` acrescenta a desativação de produtos,
nome de exibição do perfil, listas de desejos e carrinho persistente.
Antes de iniciar uma versão que contém esses recursos, aplique as migrations
na pasta `api` usando o arquivo de ambiente correspondente:

```powershell
node --env-file=.env --import=tsx src/migrate.ts
node --env-file=.env.test --import=tsx src/migrate.ts
node --env-file=.env.e2e --import=tsx src/migrate.ts
```

Para publicar, aplique primeiro a migration de produção e depois faça o deploy:

```powershell
node --env-file=.env.production.local --import=tsx src/migrate.ts
```

Rotas da interface:

| Página | Acesso e finalidade |
| --- | --- |
| `/admin/products` | Administrador: listar, cadastrar, editar, desativar e reativar produtos; ajustar estoque |
| `/account` | Usuário autenticado: editar o próprio email e nome de exibição |
| `/wishlists` | Usuário autenticado: criar e excluir listas |
| `/wishlists/[id]` | Proprietário: pesquisar produtos, salvar e remover itens sem duplicação |
| `/orders` e `/orders/[id]` | Cliente: consultar histórico, itens, preços da compra e status do pagamento |

O popup **My account** dá acesso ao perfil e às listas. O link **Manage products**
aparece apenas para administradores. A API verifica as permissões em cada
operação; ocultar o link não substitui autorização.

O seed E2E cria `customer@example.com` e `admin@example.com`, ambos com a senha
de fixture `E2EPassword123!`, somente em `b2b_e2e`. Ele não cria administradores
em produção. O cadastro público sempre cria clientes.

Produtos são desativados, sem exclusão física. Eles desaparecem do catálogo e
não podem ser comprados, mas continuam nos pedidos e nas listas existentes.
O preço unitário dos pedidos permanece o registrado na compra. O nome do
produto continua vindo do cadastro atual.

O carrinho de visitantes fica na memória da aba. Ao entrar, seus itens são
combinados com o carrinho salvo, até 20 produtos e 100 unidades por produto.
O carrinho autenticado usa `GET /cart` e `PUT /cart`; só IDs e quantidades são
gravados. Preços e disponibilidade são consultados no banco, e o checkout
volta a verificá-los. As gravações de uma aba são serializadas; entre abas ou
dispositivos, a última substituição concluída prevalece. Não há reserva de
estoque. O checkout limpa o carrinho persistido na mesma transação do pedido.
Sair limpa a memória da aba e preserva o carrinho salvo para o próximo login.
Falhas de sincronização aparecem na interface e não apagam os dados do banco.

O pagamento permanece exclusivamente simulado. A interface em
`api/src/integrations/payments` permite exercitar confirmação, falha, timeout e
resposta inconsistente; eventos repetidos continuam idempotentes. Não há
credenciais de cobrança, provedor real nem chamadas financeiras externas.

Verificações: `npm.cmd test`, `npm.cmd run check`, `npm.cmd run check:openapi`
e `npm.cmd run build` na API; `npm.cmd run lint`, `npm.cmd run build` e
`npm.cmd run test:e2e` no frontend. Os testes de expansão ficam em
`api/src/modules/ecommerce.test.ts` e os do adaptador em
`api/src/integrations/payments/payment-provider.test.ts`.
