# Laboratório full stack — Pedidos e estoque B2B

Construa um catálogo e um checkout simples com **Next.js, Express, TypeScript e PostgreSQL**. Você vai aproveitar o fluxo que já conhece do Optimizely para implementar o outro lado da integração: calcular preços, autorizar pedidos e proteger o estoque de compras simultâneas.

## Como praticar no VS Code

1. Coloque este Markdown na raiz de uma pasta vazia e abra a pasta no VS Code.
2. Faça uma lição por vez. Antes de escrever código, anote o comportamento esperado. Execute a verificação, implemente o mínimo para passar e explique a sua decisão em voz alta ou no commit.
3. Use o Codex como tutor. Depois de tentar, peça primeiro uma pista. Quando passar, peça revisão e investigue um caso de falha.

> Leia `laboratorio-full-stack-b2b.md`. Comece pela lição 0. Pode criar os arquivos com o boilerplate da lição e rodar os comandos de setup. Deixe os TODOs comigo. Em cada lição, me peça para prever o resultado antes do teste. Se eu travar, dê uma pista por vez. Revise meu código e execute as verificações comigo. Aguarde meu pedido antes de avançar ou mostrar uma solução.

O boilerplate cuida da infraestrutura e deixa as decisões de backend para você. A partir da lição 3, escreva pelo menos um teste que falhe antes de implementar a regra. A primeira meta é ver uma compra funcionar ponta a ponta; a segunda é provar em que condições ela deve falhar.

## Diretrizes para uma aplicação próxima da realidade

Construa uma API organizada por módulos, um frontend e um PostgreSQL. Introduza separação de responsabilidades, acessibilidade, segurança e testes durante cada funcionalidade. As lições posteriores aprofundam e revisam essas decisões. Continue praticando em passos pequenos, sem antecipar soluções completas.

Use inglês em identificadores, comentários, mensagens, logs, nomes de testes e exemplos de código novos. As explicações continuam em português. Os trechos iniciais abaixo registram a sequência original do laboratório; ao retomá-los, adapte-os às decisões já implementadas.

Uma funcionalidade está concluída quando tem contrato HTTP definido, validação, autorização aplicável, persistência consistente, interface responsiva e acessível, estados de erro e carregamento, testes relevantes e diagnóstico adequado. Valide os dados nas fronteiras da aplicação; TypeScript não substitui validação em execução.

Mantenha configuração validada, erros HTTP consistentes, dependências explícitas e credenciais fora do código. Documente decisões relevantes e contratos com OpenAPI, sem expor detalhes internos ou segredos. Acrescente uma revisão de segurança baseada em requisitos selecionados do OWASP ASVS e uma revisão de acessibilidade com referência WCAG 2.2 AA.

## Lição 0 — Subir API, banco e frontend

**Conceito.** São três processos com responsabilidades próprias. O Next renderiza a interface, o Express aplica regras e o PostgreSQL mantém os dados.

Use Node.js 24 LTS, npm e Docker com Compose. No terminal PowerShell, a partir da raiz:

```powershell
npx create-next-app@latest web --ts --eslint --app --use-npm --yes
mkdir api
cd api
npm init -y
npm install express@5 pg
npm install -D typescript tsx @types/node@24 @types/pg @types/express@5 supertest @types/supertest
npm pkg set type=module 'scripts.dev=tsx watch --env-file=.env src/server.ts' 'scripts.check=tsc --noEmit' 'scripts.test=tsx --env-file=.env --test src/app.test.ts'
mkdir src
cd ..
```

`compose.yaml` na raiz:

```yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_DB: b2b
      POSTGRES_USER: b2b
      POSTGRES_PASSWORD: local_dev_only
    ports:
      - '127.0.0.1:5432:5432'
    volumes:
      - data:/var/lib/postgresql/data
volumes:
  data:
```

`api/.env` (ignore `.env` e `node_modules/` no Git, usando `api/.gitignore`):

```dotenv
DATABASE_URL=postgresql://b2b:local_dev_only@127.0.0.1:5432/b2b
```

`api/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
```

`api/src/app.ts`:

```ts
import express from 'express';
import { Pool } from 'pg';

export function buildApp(databaseUrl: string) {
  const app = express();
  const db = new Pool({ connectionString: databaseUrl });

  app.use(express.json());
  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  // TODO lição 1: registrar GET /products aqui.
  return { app, close: () => db.end() };
}
```

`api/src/server.ts`:

```ts
import { buildApp } from './app.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL ausente');

const { app, close } = buildApp(databaseUrl);
const server = app.listen(3001, '127.0.0.1', () => {
  console.log('API em http://127.0.0.1:3001');
});

function shutdown() {
  server.close(async (error) => {
    await close();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
```

As extensões `.js` nos imports locais são intencionais com `NodeNext`. Em terminais separados, rode `docker compose up -d`, `cd api; npm.cmd run dev` e `cd web; npm.cmd run dev`, sempre partindo da raiz. **Verifique** `Invoke-RestMethod http://localhost:3001/health`, abra `http://localhost:3000` e execute `npm.cmd run check` dentro de `api`. `/health` confirma que a API responde. A consulta ao banco vem na lição 2.

## Lição 1 — Contrato HTTP, validação e primeiro teste

**Conceito.** Tipos TypeScript ajudam na compilação. O Express não valida os dados automaticamente. Nesta lição, valide e converta a query explicitamente; nas próximas, use uma biblioteca como Zod ou Ajv para validar os corpos das requisições.

Adicione antes do retorno de `buildApp`:

```ts
app.get('/products', (request, response) => {
  // TODO: leia limit e offset de request.query e aplique os padrões 20 e 0.
  // TODO: rejeite valores repetidos, arrays e objetos; aceite apenas inteiros.
  // TODO: valide limit entre 1 e 50 e offset >= 0; responda 400 se inválidos.
  // TODO: crie dois produtos em memória com id, sku, name, priceCents e stock.
  // TODO: aplique limit e offset aos dados e devolva response.json({ items }).
  response.status(501).json({ error: 'TODO: catálogo' });
});
```

`api/src/app.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { buildApp } from './app.js';

test('rejeita paginação inválida', async (t) => {
  const { app, close } = buildApp(process.env.DATABASE_URL!);
  t.after(close);
  const response = await request(app).get('/products?limit=0');
  assert.equal(response.status, 400);
});
```

**Verifique.** Antes de rodar, preveja o status da resposta. `npm.cmd test` passa depois de implementar a validação. Adicione um teste para `limit=1&offset=1` e confirme que recebe exatamente o segundo produto em `response.body.items`. O Supertest inicia um servidor temporário em uma porta livre para testar o Express; não depende da API estar rodando na porta 3001.

## Lição 2 — SQL, migrations e catálogo real

**Conceito.** Constraints protegem os dados em qualquer caminho de escrita. O pool gerencia conexões, e parâmetros SQL mantêm valores separados do comando.

Crie `api/migrations/001_catalog.sql` e complete os TODOs:

```sql
CREATE TABLE products (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  price_cents integer NOT NULL,
  stock integer NOT NULL
  -- TODO: adicione constraints para estoque >= 0 e preço > 0.
);

INSERT INTO products (sku, name, price_cents, stock)
VALUES ('CAB-01', 'Cabo USB-C', 2500, 1), ('HUB-01', 'Hub USB-C', 12900, 4);
```

Na raiz, execute uma vez no banco local vazio:

```powershell
Get-Content -Raw api/migrations/001_catalog.sql | docker compose exec -T db psql -U b2b -d b2b -v ON_ERROR_STOP=1 -1
```

Troque o array por uma consulta com `db.query(sql, [limit, offset])`. Complete `SELECT ... FROM products ORDER BY id LIMIT $1 OFFSET $2`, usando alias `"priceCents"`. Depois adicione busca opcional `q` pelo nome com `ILIKE` e parâmetros. Defina se `%` e `_` terão significado de wildcard e teste sua escolha.

**Verifique.** O teste de paginação usa os dados inseridos pela migration. Tente gravar estoque negativo diretamente pelo `psql` e confirme que o banco rejeita. Reinicie a API e verifique que os dados persistem.

## Lição 3 — Checkout, transações e concorrência

**Conceito.** Uma transação agrupa mudanças que devem acontecer juntas. Uma atualização condicional torna a reserva de estoque segura sob concorrência no isolamento padrão `READ COMMITTED`.

Crie a migration `002_orders.sql`. Em `orders`, adicione `id`, `customer_id`, `total_cents` e `created_at`. Nesta lição local, use um cliente fixo definido pelo servidor. Em `order_items`, adicione FKs para pedido e produto, quantidade positiva, preço unitário em centavos e chave composta `(order_id, product_id)`. Rode o mesmo comando da lição 2 com o novo arquivo.

Monte `POST /orders` com corpo `{ "items": [{ "productId": 1, "quantity": 1 }] }`. Valide o corpo com Zod ou Ajv: um limite de 20 itens e quantidade inteira entre 1 e 100. Rejeite IDs duplicados com `400`. Use o preço do banco e valide que o total cabe na coluna inteira antes de persistir.

`api/src/orders.ts`:

```ts
import type { Pool } from 'pg';

export type OrderItem = { productId: number; quantity: number };
export class StockUnavailable extends Error {}

export async function createOrder(db: Pool, customerId: number, items: OrderItem[]) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // TODO: percorra uma cópia dos itens em ordem crescente de productId.
    // TODO: reserve estoque e capture o preço para cada item.
    // TODO: calcule o total, grave pedido e itens e retorne id e totalCents.
    throw new Error('TODO: checkout'); // Substitua pelo COMMIT e pelo retorno.
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
```

Pista para a reserva: complete `UPDATE products SET stock = stock - $2 WHERE id = $1 AND ... RETURNING price_cents`. Defina o que zero linhas significa e traduza `StockUnavailable` para `409`. Um pedido gravado responde `201`. Mantenha todas as queries da transação no mesmo `client`.

**Verifique.** Prepare dados próprios em um banco `b2b_test`, aplique as migrations nele e, no teste de integração, passe `TEST_DATABASE_URL` explicitamente para `buildApp`. Dispare duas chamadas com `Promise.all` para uma unidade e confirme status `201` e `409`, estoque zero e um pedido. Teste também um carrinho em que o primeiro item tem estoque e o segundo falha. A primeira baixa deve ser revertida. Isole os dados de cada cenário e mantenha os testes que compartilham registros em sequência.

## Lição 4 — Autenticação e autorização por recurso

**Conceito.** A autenticação identifica quem fez a requisição. A autorização decide o que essa pessoa pode acessar ou modificar.

Crie `003_auth.sql` com `users` (`id`, e-mail único, hash da senha e papel `customer` ou `admin`) e `sessions` (hash do token, FK para usuário e expiração). Em um banco local descartável sem pedidos, acrescente a FK de `orders.customer_id` para `users.id`. Se quiser manter dados de exercício, crie antes o usuário correspondente ao cliente fixo e faça o vínculo na migration. Crie dois clientes e um admin com um script de seed local, usando uma biblioteca de Argon2id para hashear senhas.

```ts
app.post('/login', async (request, response) => {
  // TODO: valide email e password com Zod ou Ajv e tipe request.body.
  // TODO: confirme a senha e gere um token opaco com randomBytes(32).
  // TODO: grave somente o hash SHA-256 do token com expiração.
  // TODO: devolva o token e use 401 genérico para credenciais inválidas.
  return response.status(501).send();
});
```

Use `Authorization: Bearer <token>` para os exercícios da API. Centralize a validação da sessão, obtenha a identidade pelo usuário ligado à sessão e use essa identidade em `POST /orders` e `GET /orders/:id`. Para um cliente, filtre o pedido por `id` e `customer_id` e responda `404` se não encontrar. Implemente `PATCH /products/:id/stock` apenas para admins, com um ajuste assinado aplicado atomicamente e condicionado a estoque final não negativo. Use `401` sem sessão válida e `403` quando um cliente tentar ajustar estoque.

**Verifique.** Com dois clientes, o A consegue ler o próprio pedido e recebe `404` ao consultar o do B. Uma sessão expirada recebe `401`. Teste o `403` do cliente e a alteração bem-sucedida pelo admin.

## Lição 5 — Integrar com Next.js

**Conceito.** O frontend chama a API e representa as respostas, enquanto preços, estoque e permissões seguem definidos pelo backend.

Antes de montar as telas, leia as instruções locais do frontend e estabeleça a estrutura abaixo, adaptando-a ao diretório existente. Preserve componentes e tokens úteis já presentes. Rotas e layouts compõem funcionalidades; componentes visuais genéricos não executam consultas nem contêm regras de checkout.

```text
web/src/
  app/
  components/
    ui/
    layout/
  features/
    products/
    auth/
    cart/
    checkout/
    orders/
  lib/
    api/
    validation/
  styles/
    tokens.css
```

Se o projeto usa `web/app` sem `src`, mantenha essa convenção e organize os outros diretórios no nível correspondente. Separe código exclusivo do servidor de código enviado ao navegador. Centralize o acesso à API no servidor, com tratamento consistente de respostas e timeouts. Defina tipos de contrato e schemas de validação sem importar módulos de banco ou segredos no frontend.

Construa as primeiras fundações do design system: tokens semânticos de cores, tipografia, espaçamento, bordas, sombras e tamanhos; componentes `Button`, `Input`, `Label`, `Alert` e `Container` com variantes e estados explícitos. Coloque `ProductCard` na funcionalidade de produtos e `CheckoutForm` na de checkout. Documente exemplos de uso enquanto os componentes são construídos.

Implemente navegação por teclado, foco visível, labels, associação entre campo e mensagem de erro e anúncios de resultados assíncronos. Trabalhe layouts responsivos e estados de carregamento, vazio, falha e sucesso desde a primeira tela. Diferencie estado local de interface de dados recebidos do servidor; introduza ferramentas adicionais de estado apenas quando houver uma necessidade concreta.

Defina `API_URL=http://127.0.0.1:3001` em `web/.env.local`. Em `web/app/page.tsx` (ou `web/src/app/page.tsx`, conforme o gerador):

```tsx
export const dynamic = 'force-dynamic';

export default async function Page() {
  const response = await fetch(`${process.env.API_URL}/products`, {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Falha ao carregar catálogo');
  // TODO: leia a resposta, tipe os itens e renderize o catálogo.
  return <main><h1>Catálogo B2B</h1></main>;
}
```

Faça o login e o checkout com Server Actions. A ação de login guarda o token em um cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, com `Secure` em produção HTTPS e prazo compatível com a sessão. A ação de checkout lê o cookie no servidor e encaminha o Bearer ao Express. Use `await cookies()` do Next. Mantenha o carrinho em estado local e envie só IDs e quantidades. Modele estados de envio, erro e confirmação com ID do pedido.

**Verifique.** Compre pelo navegador, atualize a página para conferir o estoque e simule item indisponível. O carrinho permanece disponível para correção e o erro aparece na interface. Confirme que o token fica fora do JSON acessível ao navegador.

Adicione testes de componentes para interações relevantes e testes de navegador para login e compra. Faça uma revisão manual com teclado e de foco nos formulários. Defina a política de atualização de catálogo e estoque após mutações, sem cache de dados privados compartilhado entre usuários. Mantenha o código modular durante a implementação, extraindo rotas e serviços da API conforme as responsabilidades crescerem.

## Lição 6 — Retries, idempotência e pagamento simulado

**Conceito.** Uma resposta pode se perder após o commit. O cliente precisa poder repetir a mesma operação sem uma segunda baixa.

Crie `004_idempotency.sql` com uma tabela de chaves, `PRIMARY KEY (customer_id, key)`, hash do payload normalizado e referência ao pedido. Normalize os itens ordenando por ID antes do hash. Na transação do checkout:

```ts
// TODO: tente inserir a chave recebida em Idempotency-Key com ON CONFLICT DO NOTHING.
// TODO: se a chave já existir, leia-a em uma nova instrução nessa transação.
// TODO: devolva o pedido gravado se o hash coincidir, ou 409 se for diferente.
// TODO: se a chave for nova, crie o pedido e associe-o antes do COMMIT.
```

Use a mesma chave para tentativas do mesmo checkout e gere outra ao editar o carrinho. Defina a resposta da repetição como `201` com os mesmos campos retornados na criação. Depois, como desafio local, simule um webhook com `eventId` único e `orderId`. Na mesma transação, deduplique o evento e faça a transição de `pending` para `paid`; registre o evento e responda sucesso também quando ele já tiver sido processado. Deixe o simulador local. Um webhook real exige verificação de assinatura do provedor.

**Verifique.** Envie duas chamadas simultâneas com a mesma chave e confirme um único pedido e uma única baixa. Reuse a chave com quantidade diferente e espere `409`. Processe o mesmo evento duas vezes e confira uma única transição de pagamento.

## Lição 7 — Deploy, diagnóstico e performance

**Conceito.** Uma aplicação operável deixa claro quando está pronta e permite rastrear falhas. Índices devem responder a padrões de consulta observados.

### Pendências de segurança antes da publicação

Decisão de 26/11/2026: os itens abaixo ficam para a preparação do deploy e não bloqueiam o desenvolvimento local do carrinho. São requisitos antes de disponibilizar a aplicação publicamente.

- [ ] **HTTPS e proxies confiáveis.** Definir hospedagem, domínio, terminação TLS e comunicação entre Next.js e Express. Garantir cookies `Secure` em produção, configurar HSTS no ponto apropriado e restringir o acesso direto à API conforme a arquitetura. Configurar confiança apenas nos proxies conhecidos; não aceitar cabeçalhos de encaminhamento arbitrários como prova da origem.
- [ ] **Limite de login por origem.** Complementar o limite por conta já implementado com uma estratégia por origem confiável e armazenamento compartilhado. Considerar o fluxo navegador → Next.js → Express para não agrupar todos os visitantes no IP do Next.js. Definir limites e retenção e testar concorrência, expiração, clientes distintos e cabeçalhos falsificados.

**Verificação antes de publicar.** Confirmar HTTPS e atributos dos cookies no ambiente implantado; demonstrar que clientes distintos são identificados corretamente e que um cabeçalho fornecido pelo visitante não permite contornar o limite. O limite por conta e as demais proteções existentes permanecem ativos durante o desenvolvimento local.

```ts
app.get('/ready', async (_request, response) => {
  // TODO: faça SELECT 1 com timeout configurado no acesso ao banco.
  // TODO: devolva 200 ou 503 e registre a falha sem secrets ou tokens.
  return response.status(501).send();
});
```

1. Adicione `build` (`tsc --outDir dist`) e `start` (`node dist/server.js`) na API. Parametrize `HOST` e `PORT` com padrões locais; use `0.0.0.0` dentro do contêiner. Injete `DATABASE_URL` e `API_URL` no ambiente de deploy.
2. Configure CI com `npm ci`, verificação de tipos, migrations e testes em PostgreSQL separado. Inclua `npm.cmd run build` no Next e na API. Mantenha os lockfiles no repo.
3. Adicione uma tabela de controle de migrations ou use uma ferramenta de migrations. Execute as pendências uma vez por release. Publique o Next e a API com banco separado do ambiente de testes. Use contas e dados de demonstração. Configure HTTPS e limite tentativas de login antes de expor a demo publicamente.
4. Gere dados sintéticos. Rode `EXPLAIN (ANALYZE, BUFFERS)` para a consulta de histórico por cliente ordenada por data e ID. Compare com um índice composto `(customer_id, created_at DESC, id DESC)` e registre o plano que o banco escolheu.

**Verifique.** Faça um login e um pedido no ambiente publicado. Em ambiente local, desligue o banco e confirme `/ready` com `503` e `/health` com `200`. Adicione middleware de identificação de requisições e logs; use o ID da requisição para localizar a falha. O Express não inclui esse logger automaticamente.

### Registro do exercício — 02/12/2026

Frontend e API foram publicados em projetos separados na Vercel, com PostgreSQL no Supabase. A rota `/ready` respondeu `200` após a configuração do certificado CA. Login, criação de pedido e persistência no banco remoto foram conferidos manualmente. As últimas validações locais reportadas passaram: 76 testes da API e 5 testes E2E.

O experimento de consultas usou somente o banco local `b2b_performance`, com 100 clientes e 100.000 pedidos sintéticos gerados por `api/src/seed-performance.ts`. Os pedidos contêm apenas os cabeçalhos necessários à consulta de histórico, sem itens. Foram consideradas as segundas execuções de cada plano para reduzir a influência do primeiro acesso ao cache.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, total_cents, created_at
FROM orders
WHERE customer_id = 1
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

| Medida | Sem índice composto | Com índice composto |
| --- | --- | --- |
| Plano | Seq Scan e Sort (top-N heapsort) | Index Scan |
| Tempo de execução | 4,907 ms | 0,054 ms |
| Buffers shared hit no nó Limit | 742 | 17 |
| Pedidos encontrados pelo scan | 1.000 | 20 |
| Linhas removidas pelo filtro | 99.000 | Não há filtro residual nesse plano |

O índice `orders_customer_created_id_idx` usa `(customer_id, created_at DESC, id DESC)`. Nesse ensaio, a redução do tempo foi de aproximadamente 91 vezes; não representa uma garantia para outros dados, cargas ou ambientes. O índice ocupa espaço e tem custo de manutenção nas escritas. Sua criação foi registrada em `009_orders_customer_history.sql`, aplicada nos bancos locais da aplicação e no Supabase. O usuário confirmou o índice e seu registro em `schema_migrations` no banco remoto.

No banco experimental, o índice foi criado manualmente para comparar os planos e a migration 009 não foi registrada. Não execute o migrador nesse banco sem reconciliar esse histórico. Os arquivos `.env.performance.local` e `.env.production.local` são configurações locais ignoradas pelo Git. Os seeds de catálogo e cliente são executados explicitamente; não fazem parte do deploy automático.

As proteções implementadas incluem chave interna entre Next.js e Express e limite por origem de 30 tentativas em 15 minutos, compartilhado no PostgreSQL. A origem é obtida de `X-Forwarded-For` somente no ambiente Vercel e normalizada antes de gerar a chave do contador. Testes cobrem ausência/formato da origem, expiração, isolamento, concorrência e manutenção do limite após login bem-sucedido. Permanecem para revisão operacional a limpeza periódica dos contadores expirados e a verificação em produção com clientes de IPs distintos e headers falsificados; não confundir cobertura local com essa validação no ambiente publicado.

## Lição 8 — Organizar a API por módulos de negócio

**Conceito.** Com os fluxos funcionando e cobertos por testes, separe responsabilidades para facilitar a expansão do ecommerce. Faça a refatoração em passos pequenos, preservando os contratos HTTP existentes.

A separação básica começa nas lições anteriores. Nesta etapa, consolide os módulos, valide a configuração no início do processo, padronize erros HTTP, publique o contrato OpenAPI e documente limites e dependências entre módulos. Mantenha serviços independentes de Express e preserve um ponto de composição das dependências. Evite dependências circulares e compartilhamento indiscriminado de funções entre funcionalidades.

Use inglês em identificadores, comentários, mensagens, logs e nomes de testes. As explicações do laboratório continuam em português.

Organize `api/src` gradualmente:

```text
src/
  app.ts
  server.ts
  config/
    env.ts
  database/
    pool.ts
  middleware/
    authenticate.ts
    error-handler.ts
  modules/
    products/
      products.routes.ts
      products.controller.ts
      products.schema.ts
      products.service.ts
      products.repository.ts
      products.test.ts
    users/
    auth/
    orders/
    payments/
  integrations/
  test/
    setup.ts
```

Comece por `products`: mova as rotas, extraia a validação para schemas, as consultas para o repository e as regras de negócio para o service conforme necessário. O controller traduz a requisição e o resultado em HTTP. Evite criar camadas sem uma responsabilidade concreta. Deixe `app.ts` responsável por montar middlewares e módulos, e `server.ts` por iniciar e encerrar o servidor.

Centralize configuração, tratamento de erros e preparação do banco de testes. Passe as dependências explicitamente para permitir testes com banco separado. Ao extrair pedidos, mantenha o controle da transação no service e todas as consultas da operação na mesma conexão.

**Verifique.** Execute os testes e a verificação de tipos a cada módulo extraído. Confirme que status, corpos das respostas, autenticação e garantias de concorrência permanecem iguais.

## Lição 9 — Expandir o ecommerce e suas telas

**Implementação concluída em 07/12/2026.** Administração de produtos com
edição/desativação e ajuste de estoque; cadastro e edição do próprio perfil;
listas de desejos com propriedade e deduplicação; carrinho persistente;
histórico e detalhes de pedidos; contrato do pagamento simulado. As telas
incluem estados de carregamento, vazio, erro e sucesso. Consulte `SETUP.md`
para as rotas, migration e procedimentos de validação/publicação.
Por decisão do projeto, o pagamento continua exclusivamente simulado; não
integraremos provedor real. As transições avançadas do ciclo de vida do pedido,
reservas, cancelamento e processamento assíncrono permanecem na lição 13.

**Conceito.** Cada funcionalidade nova precisa de persistência, regras, autorização, contrato HTTP e interface. Implemente uma funcionalidade por vez, começando pelo teste do comportamento esperado.

1. **Gestão de produtos.** Proteja o cadastro existente para admins. Adicione edição e desativação de produtos, preservando o histórico dos pedidos. Crie no frontend uma área administrativa com listagem, formulário e mensagens de validação.
2. **Conta do cliente.** Implemente cadastro, consulta e edição do próprio perfil. Mantenha o papel de admin fora dos campos editáveis pelo cliente. Crie telas de cadastro, login e perfil.
3. **Listas de desejos.** Crie o módulo `wishlists`, com listas pertencentes a um usuário e produtos sem duplicação dentro da mesma lista. Adicione criação, consulta e remoção de itens, verificando a propriedade do recurso. Construa as telas correspondentes.
4. **Carrinho persistente.** Crie o módulo `carts` e permita recuperar o carrinho após novo login. Recalcule preços e confira estoque no checkout. Integre o carrinho persistente à interface existente.
5. **Histórico de pedidos.** Adicione listagem paginada e tela de detalhes para o cliente autenticado. Exiba os preços registrados na compra e os estados do pedido e do pagamento.
6. **Serviços externos.** Extraia o pagamento simulado para uma interface em `integrations` e introduza um adaptador de sandbox quando apropriado. Pratique falhas, timeouts e eventos repetidos antes de considerar operações reais.

Organize o frontend por funcionalidades, extraindo componentes, chamadas à API e validações conforme a necessidade. Inclua estados de carregamento, lista vazia, erro e sucesso; use formulários acessíveis. Mantenha credenciais e tokens no servidor, como definido na lição 5.

**Verifique.** Cubra regras e permissões com testes da API. Adicione testes de navegador para cadastro/login, lista de desejos, carrinho e compra. Confirme que um cliente não consegue acessar ou alterar os recursos de outro, inclusive chamando a API diretamente.

## Lição 10 — Observabilidade: logs, métricas, traces e alertas

**Reorganização em 08/12/2026.** A base local está implementada: logs
estruturados e correlacionados, métricas HTTP e do pool, tracing da API e do
PostgreSQL, Collector, Prometheus, Tempo e Grafana. Por decisão do aluno, as
pendências serão retomadas depois da lição 14, antes da revisão final. Seguimos
agora para a lição 11; esta lição ainda não está integralmente concluída.

**Conceito.** Use os sinais da aplicação para entender o comportamento de uma compra e diagnosticar falhas. Aprofunde os health checks e logs introduzidos na lição 7, acompanhando o caminho entre Next.js, Express, PostgreSQL e pagamento simulado.

1. **Logs estruturados.** Registre eventos em JSON com timestamp, nível, serviço, ambiente, método HTTP, rota, status e duração. Correlacione os eventos com `requestId` e, quando disponível, `traceId`. Registre erros inesperados no tratamento centralizado e eventos de negócio relevantes, como criação de pedido e conflito de estoque. Use mensagens e campos em inglês. Exclua senhas, tokens, cookies, cabeçalhos de autenticação e dados pessoais desnecessários; evite registrar corpos completos das requisições.
2. **Métricas.** Meça volume de requisições, taxa de erros, duração em histograma e estado do pool de conexões. Acompanhe resultados do checkout, distinguindo conflitos de estoque esperados de falhas internas. Use rótulos de cardinalidade limitada: método, status e modelo da rota, como `/orders/:id`. Não use IDs de usuários, pedidos, tokens ou URLs completas como rótulos.
3. **Tracing distribuído.** Instrumente os serviços com OpenTelemetry e propague o contexto de trace nas chamadas do servidor Next.js para o Express e do Express para o pagamento simulado. Observe spans HTTP e de banco e adicione um span para a operação de checkout. Inicialize a instrumentação antes dos módulos que ela precisa instrumentar. Correlacione os logs com os traces e configure amostragem conforme o ambiente.
4. **Ambiente local e dashboards.** Acrescente ao Compose uma stack local para receber e visualizar telemetria, por exemplo OpenTelemetry Collector, Prometheus, Grafana e um backend de traces. Monte um dashboard com tráfego, erros, latência p95, resultados do checkout e conexões do banco. Mantenha endpoints de métricas e interfaces de diagnóstico restritos ao ambiente local ou à rede de operação.
5. **Objetivos e alertas.** Defina um objetivo de disponibilidade e um de latência para o checkout, documentando quais resultados entram no cálculo e a janela de avaliação. Crie alertas para aumento sustentado de erros internos e latência, com volume mínimo para evitar conclusões com poucas amostras. Escreva um procedimento curto para investigar cada alerta usando dashboard, trace e logs.
6. **Exercício de incidente.** Introduza atraso e falha controlados no pagamento simulado e simule indisponibilidade do banco apenas no ambiente de exercício. Use a telemetria para identificar a dependência responsável, remova a falha e confirme a recuperação. Diferencie falha de negócio, como estoque insuficiente, de falha operacional.

**Verifique.** Partindo de uma compra no navegador, localize seu trace e os logs relacionados. Provoque lentidão no pagamento e mostre o span responsável pelo aumento da duração. Provoque uma falha interna e confira a métrica e o alerta correspondentes. Verifique a ausência de credenciais na telemetria, confirme que as rotas usam rótulos normalizados e execute os testes existentes para garantir que a instrumentação preserva os contratos HTTP.

## Lição 11 — Consolidar o design system e a qualidade do frontend

**Conceito.** Um design system inclui fundamentos visuais, componentes, comportamento, acessibilidade e documentação. Amplie as fundações iniciadas na lição 5 usando necessidades reais das telas.

1. Consolide tokens semânticos e regras de uso. Defina temas quando houver necessidade e preserve contraste e foco em todos eles.
2. Amplie a biblioteca com checkbox, select, dialog, menu, tabs, table, pagination, skeleton e feedback. Defina contratos de propriedades, composição e estados; reutilize primitivas acessíveis quando apropriado. Componentes de produto permanecem nas funcionalidades.
3. Monte um catálogo visual com exemplos, variantes, estados e orientações de uso. Inclua testes de interação e regressão visual em cenários estáveis, além de revisão manual de teclado e leitor de tela nos fluxos críticos.
4. Revise responsividade, navegação, recuperação de erros e preservação dos dados de formulários. Use WCAG 2.2 AA como referência de avaliação, combinando verificações automáticas e manuais.
5. Meça carregamento e interação em builds de produção. Investigue imagens, fontes, JavaScript enviado ao cliente, chamadas redundantes e fronteiras servidor/cliente. Estabeleça metas mensuráveis para Core Web Vitals e tamanho dos recursos, documentando condições de medição.
6. Documente cache e invalidação por tipo de dado: catálogo público, estoque, carrinho e conta. Teste atualização após mutações e isolamento de dados privados. Revise metadados e indexação das páginas públicas de produto.

**Verifique.** Construa uma nova tela combinando os componentes existentes. Execute testes de componentes, navegador e regressão visual no CI. Demonstre uma compra com teclado em viewport móvel e desktop e registre os problemas encontrados e as medições de performance.

## Lição 12 — Segurança e ciclo de vida das contas

**Conceito.** Segurança é uma propriedade contínua da aplicação. Consolide os controles introduzidos nas funcionalidades e verifique as fronteiras entre navegador, Next.js, API e banco.

1. Modele ameaças dos fluxos de login, checkout, administração e serviços externos. Selecione requisitos aplicáveis do OWASP ASVS e registre evidências de verificação.
2. Mantenha login, expiração e logout com revogação da sessão atual. Recuperação de senha, verificação de email e gestão ampliada de sessões foram retiradas do escopo do projeto.
3. Aplique limites de requisições e tamanho de payload, mensagens de autenticação consistentes, limites de tentativas e autorização por recurso. Proteja o cadastro de produtos para admins e teste todas as operações administrativas.
4. Revise cookies, origem das requisições e proteção contra CSRF nos fluxos com cookies, incluindo Server Actions. Defina CORS quando houver chamadas entre origens, cabeçalhos de segurança e política de conteúdo compatíveis com o frontend. CORS não substitui autorização.
5. Centralize erros sem retornar stack traces ou SQL ao cliente. Revise logs, dependências, segredos por ambiente e permissões mínimas do usuário do banco. Trate rotação de credenciais e dados pessoais nos procedimentos operacionais.

**Verifique.** Teste logout, token revogado, sessão expirada, tentativas sem permissão e acesso a recursos de outro cliente. Confirme os limites configurados e a ausência de segredos no bundle do frontend e nas respostas.

## Lição 13 — Estados do pedido e processamento assíncrono

**Conceito.** Pagamento, estoque, notificações e pedidos têm ciclos de vida diferentes. Defina estados e transições permitidas antes de acrescentar automações.

1. Modele estados do pedido e pagamento e as regras de cancelamento, falha, expiração e devolução de estoque. Registre mudanças relevantes para auditoria. Defina se o estoque é reservado ou consumido em cada estado.
2. Introduza reservas com expiração quando o pagamento for assíncrono. Garanta que confirmação, cancelamento e expiração concorrentes não devolvam ou consumam estoque duas vezes.
3. Mova notificações e tarefas demoradas para um worker. Implemente entrega de eventos após commit com outbox transacional quando necessário, evitando perder o evento entre a gravação do pedido e a publicação.
4. Configure retries com atraso, limites e tratamento de tarefas que continuam falhando. Faça consumidores idempotentes, com deduplicação, e permita investigar e repetir falhas de forma controlada.
5. Mantenha o pagamento simulado, conforme o escopo acordado. Exercite eventos repetidos, eventos conflitantes, confirmação após cancelamento/expiração e reenvio para resolver um resultado incerto. Provedor real, webhook assinado e estornos reais não fazem parte desta implementação.

**Verifique.** Simule queda do worker, evento repetido, cancelamento simultâneo à confirmação e expiração de reserva. Confirme consistência de estoque, ausência de efeitos duplicados e recuperação após reinício. Mostre os estados e erros correspondentes no frontend.

**Implementação concluída.** Cancelamento autenticado e idempotente, estados separados de pedido/pagamento, reservas opcionais de 15 minutos, expiração por worker, outbox transacional e auditoria assíncrona com deduplicação, retries limitados e reexecução de eventos mortos. O frontend mostra cancelamento e expiração. Consulte `api/ORDER-LIFECYCLE.md` para operação, testes e limites. Reservas ficam desabilitadas até existir worker hospedado; o provisionamento desse processo em produção pertence à entrega operacional.

## Lição 14 — Entrega, recuperação e capacidade

**Conceito.** Uma aplicação operável precisa ser atualizada e recuperada sem depender da memória de quem a criou. Aprofunde o deploy da lição 7 e a observabilidade da lição 10.

1. Separe desenvolvimento, testes e staging, com configuração validada e segredos por ambiente. Automatize lint, tipos, testes relevantes, migrations e builds no CI; use dados isolados para cada execução.
2. Planeje migrations compatíveis com versões durante o deploy, execução única e estratégia de correção ou reversão da aplicação. Documente a ordem de implantação e smoke tests após o deploy.
3. Automatize backups e pratique restauração em um banco separado. Defina objetivos de perda aceitável de dados e tempo de recuperação e valide-os no exercício. Backup só está verificado após restaurar e consultar os dados.
4. Faça testes de carga em ambiente controlado com tráfego representativo. Observe latência, erros, CPU, memória, queries e saturação do pool. Otimize a partir das medições e estabeleça limites de capacidade.
5. Documente inicialização, deploy, diagnóstico, rotação de segredos, restauração e resposta a incidentes. Registre decisões arquiteturais relevantes e limites conhecidos da aplicação de estudo.

**Verifique.** Recrie o ambiente seguindo a documentação, restaure um backup, execute os testes de fumaça e demonstre um deploy com migrations. Registre resultados do teste de carga e uma melhoria medida. Use métricas e traces para explicar o gargalo encontrado.

## Retomada da observabilidade — depois da lição 14

Concluir as pendências da lição 10 usando os fluxos finais da aplicação:

1. Instrumentar o servidor Next.js e propagar o contexto para formar o trace
   completo frontend → API → PostgreSQL.
   **Validado localmente em 15/12/2026:** trace da home com os dois serviços,
   63 spans e consultas ao banco; propagação por `traceparent`. Configuração
   e passos de verificação em `observability/README.md`. Não habilitado em produção.
2. Adicionar spans de negócio para checkout e pagamento simulado, além de
   métricas dos resultados do checkout que distingam conflitos esperados de
   falhas operacionais.
3. Configurar e verificar a amostragem dos traces por ambiente.
   **Configuração local aplicada em 16/12/2026:** `parentbased_always_on` na API
   e no frontend; fluxo completo observado após reinício. Produção desabilitada.
   A supressão de traces com pai não amostrado não foi testada separadamente.
4. Finalizar os dashboards adiados, incluindo erros, resultados do checkout e
   estado do pool.
5. Definir objetivos de disponibilidade/latência, alertas com volume mínimo e
   procedimentos de investigação.
6. Executar um incidente controlado com atraso/falha no simulador ou
   indisponibilidade do banco de exercício, localizar a causa na telemetria e
   confirmar a recuperação.
7. Documentar a configuração e os limites de observabilidade de produção antes
   de considerar o monitoramento operacional concluído.

## Revisão final

- Demonstre uma compra e mostre o registro no banco.
- Explique por que a leitura do estoque seguida de uma atualização incondicional pode vender a última unidade duas vezes.
- Mostre como o código distingue `401`, `403`, `404` e `409`.
- Explique o que ocorre se a API gravar o pedido e a resposta se perder.
- Investigue uma compra lenta usando métricas, traces e logs correlacionados e explique como distinguir um conflito de estoque de uma falha interna.
- Como extensão, exponha o catálogo em GraphQL reaproveitando a mesma consulta e compare o contrato com o REST.

## Documentação de apoio

- [Express — API e TypeScript](https://expressjs.com/en/5x/api.html)
- [Instalação do Next.js](https://nextjs.org/docs/app/getting-started/installation)
- [Transações com node-postgres](https://node-postgres.com/features/transactions)
- [Isolamento de transações no PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html)
