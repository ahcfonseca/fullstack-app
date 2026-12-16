# Setup and local development

Installation, local environment configuration, administrator access, and command reference for Techstore. Return to the [project overview](README.md). Commands start at the repository root unless a different directory is specified.

## Local setup

### Prerequisites

- Node.js **24.x** and npm
- Docker with Docker Compose support
- Git
- Local ports `3000`, `3001`, and `5432` available

Commands below use `npm` and `npx`. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution policy blocks the PowerShell shims.

### 1. Clone and install

```bash
git clone https://github.com/ahcfonseca/fullstack-app.git
cd fullstack-app
npm --prefix api ci
npm --prefix web ci
```

Each application has its own dependencies and lockfile. No root-level `npm install` is required.

### 2. Start PostgreSQL

From the repository root:

```bash
docker compose up -d db
docker compose exec db pg_isready -U b2b -d b2b
```

Compose creates the `b2b` database when the volume is first initialized. Create the test databases once:

```bash
docker compose exec db psql -U b2b -d postgres -c "CREATE DATABASE b2b_test;"
docker compose exec db psql -U b2b -d postgres -c "CREATE DATABASE b2b_e2e;"
```

Existing databases do not need to be recreated. Local database credentials are defined in `compose.yaml` and are for local development only.

### 3. Configure environments

Use `api/.env.example` as a reference and create the environment files below. They are ignored by Git. Replace `<local-password>` with the local database password from `compose.yaml`.

**`api/.env`** — development:

```dotenv
NODE_ENV=development
DATABASE_URL=postgresql://b2b:<local-password>@127.0.0.1:5432/b2b
HOST=127.0.0.1
PORT=3001
```

**`api/.env.test`** — API tests:

```dotenv
NODE_ENV=test
DATABASE_URL=postgresql://b2b:<local-password>@127.0.0.1:5432/b2b_test
```

**`api/.env.e2e`** — browser tests:

```dotenv
NODE_ENV=test
DATABASE_URL=postgresql://b2b:<local-password>@127.0.0.1:5432/b2b_e2e
```

**`web/.env.local`** — API address used by the Next.js server:

```dotenv
API_URL=http://127.0.0.1:3001
```

`API_INTERNAL_KEY` is optional in development. When enabled, configure the same 64-character hexadecimal value in both applications. Do not expose it through a `NEXT_PUBLIC_` variable. Playwright supplies its own internal key for isolated test servers.

Existing shell variables take precedence over files loaded by Node.js. If an old `DATABASE_URL` is overriding your configuration, remove it from the current terminal before starting the applications.

### 4. Apply migrations and seed the catalog

From the repository root, enter `api`:

```bash
cd api
node --env-file=.env --import=tsx src/migrate.ts
node --env-file=.env.test --import=tsx src/migrate.ts
node --env-file=.env.e2e --import=tsx src/migrate.ts
node --env-file=.env --import=tsx src/seed-catalog.ts
```

The catalog seed inserts sample products and skips existing SKUs. Migrations manage structure; seeds provide initial data. Products can also be created through the administration interface.

Optionally, create a development customer:

```bash
npm run seed:dev
```

The development seed is defined in [`api/src/seed-dev.ts`](api/src/seed-dev.ts). You can also create an account at `/register`.

### 5. Start the API and frontend

Open two terminals, each starting at the repository root.

**API terminal:**

```bash
cd api
npm run dev
```

**Frontend terminal:**

```bash
cd web
npm run dev
```

| Service | Local address |
| --- | --- |
| Storefront | [http://localhost:3000](http://localhost:3000) |
| Component catalog | [http://localhost:3000/design-system](http://localhost:3000/design-system) |
| API health | [http://127.0.0.1:3001/health](http://127.0.0.1:3001/health) |
| API readiness | [http://127.0.0.1:3001/ready](http://127.0.0.1:3001/ready) |

`/health` checks application responsiveness; `/ready` also queries the database. Both require `X-Internal-Api-Key` when internal authentication is enabled.

Use `Ctrl+C` to stop the application servers. From the root, `docker compose stop db` stops PostgreSQL without removing its data.

### Local administrator access

Register an account at `/register`. To grant local administrator access, replace the email below with the registered account's email:

```bash
docker compose exec db psql -U b2b -d b2b -c "UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';"
```

Sign in again and visit `/admin/products`, or select **My account → Manage products**. Public registration never grants administrator permissions.

## Command reference

### API — run inside `api`

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with reload and `.env` variables |
| `npm run dev:trace` | Local server with OpenTelemetry tracing |
| `npm run check` | Type checking, including tests |
| `npm run check:openapi` | HTTP contract validation |
| `npm test` | Test suite with `.env.test` |
| `npm run test:ci` | Tests using environment variables supplied by the caller |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run `dist/server.js`; environment variables must already be configured |
| `npm run migrate` | Apply migrations using the current `DATABASE_URL` |
| `npm run seed:dev` | Create a development customer in `b2b` |

`start` and `migrate` do not load `.env` automatically. To select a migration environment explicitly, use `node --env-file=... --import=tsx src/migrate.ts`.

### Frontend — run inside `web`

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with reload |
| `npm run lint` | ESLint checks |
| `npm run build` | Production build |
| `npm start` | Serve an existing production build |
| `npm run test:e2e` | Full browser test suite |
| `npm run test:e2e -- tests/e2e/design-system.spec.ts` | Component catalog tests |
| `npm run test:visual` | Compare desktop/mobile catalog and dialog screenshots against versioned Windows references |
| `npm run test:visual:update` | Regenerate visual references after an intentional design change; inspect images before committing |

Use `dev` for local development. `build` followed by `start` allows production-mode rendering checks, but sign-in/registration in that mode require a trusted Vercel origin. E2E runs provide their own test configuration; a normal local `start` does not use that configuration.

## Database

`b2b`, `b2b_test`, and `b2b_e2e` separate development, API integration tests, and browser tests. Performance benchmarks use a dedicated local database, `b2b_performance`.

[`api/migrations`](api/migrations) covers the catalog, orders, accounts/sessions, product details, authentication/registration limits, idempotency, simulated payments, the order-history index, and ecommerce expansion.

The runner records migration names in `schema_migrations`, sorts execution, uses one transaction per migration, and acquires an advisory lock to coordinate concurrent runners. Repeated execution applies only unrecorded migrations. Subsequent schema changes should use new migration files.

Persistence uses primary/foreign keys, `UNIQUE` and `CHECK` constraints, parameterized SQL, and a bounded connection pool with timeouts. The `orders_customer_created_id_idx` index supports customer history ordered by date and ID. Query-plan analysis uses `EXPLAIN ANALYZE`, buffers, and sequential/index scan comparisons.

Inspect local tables and migration history from the repository root:

```bash
docker compose exec db psql -U b2b -d b2b -c "\dt"
docker compose exec db psql -U b2b -d b2b -c "SELECT name, applied_at FROM schema_migrations ORDER BY name;"
```

`api/scripts/baseline.sql` supports legacy databases whose existing schema was verified before migration tracking was introduced. It is not part of a fresh installation: use the migration runner for an empty database.


## Testing

After applying migrations to `b2b_test` and `b2b_e2e`, run the API checks from `api/`:

```bash
npm run check
npm run check:openapi
npm test
npm run build
```

The API suite starts at `api/src/test/index.test.ts`. Shared setup resets `b2b_test`; never configure these tests against a database whose data must be preserved.

From `web/`, run:

```bash
npm run lint
npx playwright install chromium
npm run test:e2e
```

Playwright resets `b2b_e2e`, prepares customer and administrator fixtures using [`api/src/seed-e2e.ts`](api/src/seed-e2e.ts), and starts isolated servers on ports 3100 and 3101. Do not start those servers manually. Fixture accounts are local test data and must not be reused in production.

## Operational guides

- [Local tracing, sampling, log correlation, metrics, and alerts](observability/README.md)
- [Deployment, smoke checks, and recovery](DEPLOYMENT.md)
- [Order lifecycle and background worker](api/ORDER-LIFECYCLE.md)
- [Database backup and restore](api/BACKUP-RESTORE.md)
- [Catalog load testing](api/LOAD-TESTING.md)
