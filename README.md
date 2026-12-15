# Techstore — Full-Stack Ecommerce

A full-stack ecommerce application with a responsive storefront, customer accounts, persistent carts, transactional checkout, order history, wishlists, and product administration.

**Live application:** [fullstack-app-ogsd.vercel.app](https://fullstack-app-ogsd.vercel.app/)

The application combines a Next.js frontend, an Express API, and PostgreSQL, with automated tests, a reusable design system, and local observability infrastructure. Payments are simulated; no real payment provider is integrated.

This README is the shared entry point for backend and frontend setup, architecture, commands, testing, and deployment. Run each application's commands from its own directory as indicated below.

## Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture and Decisions](#architecture-and-decisions)
- [Local Setup](#local-setup)
- [Command Reference](#command-reference)
- [Testing and CI](#testing-and-ci)
- [Database](#database)
- [Security](#security)
- [Observability](#observability)
- [Deployment](#deployment)
- [Current Limitations and Planned Improvements](#current-limitations-and-planned-improvements)

## Features

| Area | Capabilities |
| --- | --- |
| Storefront | Responsive homepage and API-backed product catalog with images, descriptions, and prices. |
| Accounts | Customer registration, sign-in, sign-out, sessions, and profile updates. |
| Cart | Add/remove products, adjust quantities, synchronize with an account, and merge guest items on sign-in. |
| Checkout | Stock validation, transactional order creation, and recovery when an order response is lost. |
| Orders | Paginated history, order details, purchase-time prices, separate order/payment states, and atomic cancellation with stock restoration. |
| Wishlists | Create/delete lists, search for products, and add/remove items. |
| Administration | Create/edit products, deactivate/reactivate listings, and adjust stock. |
| Design system | Semantic tokens, reusable components, a visual catalog, and interaction tests. |
| Diagnostics | Health, readiness, structured logs, metrics, and local tracing. |

Private operations are scoped to the authenticated user. Public registration always creates a customer and cannot grant administrator permissions.

### Pages

| Frontend route | Purpose |
| --- | --- |
| `/` | Homepage and catalog. |
| `/login` and `/register` | Sign-in and registration. |
| `/checkout` | Order review and submission. |
| `/account` | Authenticated profile. |
| `/orders` and `/orders/[id]` | Order history and details. |
| `/wishlists` and `/wishlists/[id]` | Wishlists and saved products. |
| `/admin/products` | Product administration. |
| `/design-system` | Component variants, states, and usage guidelines. |

Cart and account shortcuts are available in the storefront header.

## Technology Stack

Exact installed versions are recorded in each application's `package-lock.json`.

| Layer | Technologies |
| --- | --- |
| Backend | Node.js 24, TypeScript, Express 5, and `tsx` for development and scripts. |
| Persistence | Local PostgreSQL 17, the `pg` driver, parameterized SQL, and versioned SQL migrations. |
| Validation | Zod on both backend and frontend, including API response validation. |
| Authentication | Argon2id for passwords; `node:crypto` for random tokens and session hashes. |
| HTTP security | Helmet in the API; cookies and Content Security Policy in Next.js. |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Server Components, and Server Actions. |
| UI state | React Context API and hooks for cart state and forms. |
| Styling | CSS Modules, semantic CSS variables, Tailwind CSS 4, and Inter through `next/font`. |
| API testing | `node:test`, `node:assert/strict`, Supertest, and an isolated PostgreSQL database. |
| Browser testing | Playwright with Chromium. |
| Quality and contracts | TypeScript, ESLint, OpenAPI, and Redocly CLI. |
| Local infrastructure | Docker Desktop and Docker Compose. |
| Version control and CI | Git, GitHub, and GitHub Actions. |
| Hosting | Vercel for the frontend and API; Supabase for PostgreSQL. |
| Observability | JSON logs, `prom-client`, Prometheus, OpenTelemetry, Collector, Tempo, and Grafana. |

## Architecture and Decisions

### Request flow

```mermaid
flowchart LR
    Browser[Browser / React] --> Next[Next.js server]
    Next -->|HTTP + internal key| API[Express API]
    API --> Controller[Controller]
    Controller --> Service[Service when needed]
    Service --> Repository[Repository / SQL]
    Controller -->|Simple queries| Repository
    Repository --> DB[(PostgreSQL)]
```

The browser communicates with Next.js. Server-side API clients use `server-only` modules, keeping the internal API key out of client JavaScript. Server Components handle reads, while Server Actions coordinate mutations and session cookies.

### Feature-based organization

```text
fullstack-app/
├── api/
│   ├── server.ts                  # Vercel entry point
│   ├── migrations/                # Versioned SQL migrations
│   ├── certs/                     # Public database CA certificate
│   ├── scripts/                   # Database administration scripts
│   ├── openapi.json               # HTTP API contract
│   └── src/
│       ├── app.ts                 # Application composition
│       ├── server.ts              # Local HTTP server
│       ├── config/                # Environment validation
│       ├── database/              # Pool and migration runner
│       ├── middleware/            # Authentication, security, logs and errors
│       ├── integrations/payments/ # Simulated payment provider
│       ├── modules/               # auth, users, products, carts, orders,
│       │                          # wishlists, payments and health
│       ├── observability/         # Logs, metrics and tracing
│       └── test/                  # Test entry point, fixtures and helpers
├── web/
│   ├── app/                       # Routes, loading and error boundaries
│   ├── components/
│   │   ├── ui/                    # Reusable design system primitives
│   │   └── layout/                # Header, footer and page container
│   ├── features/                  # Product, account, cart and checkout flows
│   ├── lib/api/                   # Server-only API clients
│   ├── styles/                    # Semantic design tokens
│   ├── public/images/             # Storefront assets
│   └── tests/e2e/                 # Browser tests
├── observability/                 # Prometheus, Collector, Tempo and Grafana
├── .github/workflows/ci.yml
└── compose.yaml
```

Within the API, **routes** map endpoints to handlers, **controllers** adapt HTTP input/output, **services** coordinate business rules and transactions, **repositories** execute SQL, and **schemas** validate data. Simple queries can go directly from a controller to a repository without an intermediate service.

This separation keeps responsibilities focused and reduces coupling. Services do not depend on Express request/response objects. `app.ts` composes dependencies and allows tests to construct the application without opening a port.

### Key decisions

- **Explicit SQL without an ORM:** repositories keep queries, locking, and transaction behavior directly visible and controllable.
- **Integer monetary values:** prices and totals are stored in cents, with supported limits checked before persistence.
- **Database-enforced stock updates:** checkout uses conditional updates. Products are processed in a consistent order to reduce deadlock risk.
- **One transaction per order:** stock changes, order creation, line items, and persisted cart cleanup share a connection. Failures roll back the operation.
- **Customer-scoped idempotency:** retrying the same checkout operation retrieves its original order, preventing duplicate orders and stock deductions. The frontend retains the key while an outcome is uncertain.
- **Simulated payments:** an adapter supports confirmation, failure, timeout, and repeated events. The simulation endpoint requires administrator access and is not mounted in production.
- **Preserved order history:** deactivating a product prevents new purchases without deleting previous orders. Order items retain purchase-time prices; names are read from the current product record.
- **Carts do not reserve stock:** guest carts live in tab memory; authenticated carts are persisted. Only product IDs and quantities are stored. Checkout revalidates prices and availability.
- **Cart concurrency:** writes within a tab are serialized. Across tabs/devices, the last completed replacement wins. Limits are 20 distinct products and 100 units per product.
- **Context API for shared state:** the cart uses React Context without adding Redux or Zustand.
- **No shared cache for private data:** API clients use `no-store`, and mutations revalidate affected pages. Further cache policy refinement is planned.
- **Localized failures:** catalog unavailability does not prevent the rest of the homepage from rendering. Routes provide loading and error recovery states.
- **Local image assets:** PostgreSQL stores image paths, and Next.js serves files from `web/public/images`. Image uploads and external media storage are not implemented.

### Design system

The initial visual reference used desktop/mobile PNG exports of the FORM storefront, with Inter typography, adapted to the Techstore brand. Visual values were estimated from those references rather than extracted from Figma variables.

The system uses semantic tokens and CSS Modules. Components include Button, ButtonLink, TextField, Textarea, Select, Checkbox, Dialog, Menu, Tabs, Table, Pagination, Feedback, and Skeleton/LoadingState. UI primitives do not own business rules.

The `/design-system` catalog documents variants, states, and usage. Tests cover accessible associations, focus, keyboard interactions, responsive layout, and reduced motion. Automated checks do not replace manual screen-reader evaluation or establish WCAG conformance.

See the [component contracts](web/DESIGN-SYSTEM.md) and [visual foundations](web/styles/DESIGN-FOUNDATIONS.md).

## Local Setup

### Prerequisites

- Node.js **24.x** and npm.
- Docker Desktop running with Docker Compose support.
- Git and available local ports: `3000`, `3001`, and `5432`.

Commands below use **PowerShell on Windows**. `npm.cmd` and `npx.cmd` avoid PowerShell `.ps1` execution-policy restrictions. In other shells, use `npm` and `npx`.

### 1. Clone and install

```powershell
git clone https://github.com/ahcfonseca/fullstack-app.git
cd fullstack-app
npm.cmd --prefix api ci
npm.cmd --prefix web ci
```

Each application has its own dependencies and lockfile. No root-level `npm install` is required.

### 2. Start PostgreSQL

From the repository root:

```powershell
docker compose up -d db
docker compose exec db pg_isready -U b2b -d b2b
```

Compose creates `b2b` when the database volume is first initialized. Create the test databases once:

```powershell
docker compose exec db psql -U b2b -d postgres -c "CREATE DATABASE b2b_test;"
docker compose exec db psql -U b2b -d postgres -c "CREATE DATABASE b2b_e2e;"
```

Existing databases do not need to be recreated. The Compose password, `local_dev_only`, is for local use only.

### 3. Configure environments

Copy the API template:

```powershell
Copy-Item api/.env.example api/.env
```

Create the following files. They are ignored by Git.

**`api/.env`** — development:

```dotenv
NODE_ENV=development
DATABASE_URL=postgresql://b2b:local_dev_only@127.0.0.1:5432/b2b
HOST=127.0.0.1
PORT=3001
```

**`api/.env.test`** — API tests:

```dotenv
NODE_ENV=test
DATABASE_URL=postgresql://b2b:local_dev_only@127.0.0.1:5432/b2b_test
```

**`api/.env.e2e`** — browser tests:

```dotenv
NODE_ENV=test
DATABASE_URL=postgresql://b2b:local_dev_only@127.0.0.1:5432/b2b_e2e
```

**`web/.env.local`** — API address used by the Next.js server:

```dotenv
API_URL=http://127.0.0.1:3001
```

`API_INTERNAL_KEY` is optional in development. When enabled, configure the same 64-character hexadecimal value in both applications. Do not expose it through a `NEXT_PUBLIC_` variable. Playwright supplies its own internal key for isolated test servers.

Existing shell variables take precedence over files loaded by Node.js. If an old database connection is overriding your configuration, remove that variable from the current terminal:

```powershell
if (Test-Path Env:DATABASE_URL) { Remove-Item Env:DATABASE_URL }
```

### 4. Apply migrations and seed the catalog

From the repository root, enter `api`:

```powershell
cd api
node --env-file=.env --import=tsx src/migrate.ts
node --env-file=.env.test --import=tsx src/migrate.ts
node --env-file=.env.e2e --import=tsx src/migrate.ts
node --env-file=.env --import=tsx src/seed-catalog.ts
```

The catalog seed inserts sample products and skips existing SKUs. Migrations manage structure; seeds provide initial data. Products can also be created through the administration interface.

Optionally, create a development customer:

```powershell
npm.cmd run seed:dev
```

This creates `customer@example.com` with the local password `DevPassword123!`, without modifying an existing account. You can also register another account at `/register`.

### 5. Start the API and frontend

Open two terminals, each starting at the repository root.

**API terminal:**

```powershell
cd api
npm.cmd run dev
```

**Frontend terminal:**

```powershell
cd web
npm.cmd run dev
```

| Service | Local address |
| --- | --- |
| Storefront | [http://localhost:3000](http://localhost:3000) |
| Component catalog | [http://localhost:3000/design-system](http://localhost:3000/design-system) |
| API health | [http://127.0.0.1:3001/health](http://127.0.0.1:3001/health) |
| API readiness | [http://127.0.0.1:3001/ready](http://127.0.0.1:3001/ready) |

`/health` checks application responsiveness; `/ready` also queries the database. Both require `X-Internal-Api-Key` when internal authentication is enabled.

Use `Ctrl+C` to stop application servers. From the root, `docker compose stop db` stops PostgreSQL without removing its data.

### Local administrator access

Register an account at `/register`. To grant local administrator access, replace the email below with the registered account's email:

```powershell
docker compose exec db psql -U b2b -d b2b -c "UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';"
```

Sign in again and visit `/admin/products`, or select **My account → Manage products**. Public registration never grants administrator permissions.

## Command Reference

### API — run inside `api`

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Development server with reload and `.env` variables. |
| `npm.cmd run dev:trace` | Local server with OpenTelemetry tracing. |
| `npm.cmd run check` | Type checking, including tests. |
| `npm.cmd run check:openapi` | HTTP contract validation. |
| `npm.cmd test` | Test suite with `.env.test`. |
| `npm.cmd run test:ci` | Tests using environment variables already supplied by the caller. |
| `npm.cmd run build` | Compile to `dist/`. |
| `npm.cmd start` | Run `dist/server.js`; environment variables must already be configured. |
| `npm.cmd run migrate` | Apply migrations using the current `DATABASE_URL`. |
| `npm.cmd run seed:dev` | Create a development customer in `b2b`. |

To run compiled code with local configuration after building:

```powershell
node --env-file=.env dist/server.js
```

`start` and `migrate` do not load `.env` automatically. To select a migration environment explicitly, use `node --env-file=... --import=tsx src/migrate.ts`.

### Frontend — run inside `web`

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Development server with reload. |
| `npm.cmd run lint` | ESLint checks. |
| `npm.cmd run build` | Production build. |
| `npm.cmd start` | Serve an existing production build. |
| `npm.cmd run test:e2e` | Full browser test suite. |
| `npm.cmd run test:e2e -- tests/e2e/design-system.spec.ts` | Component catalog tests. |
| `npm.cmd run test:visual` | Compare desktop/mobile catalog and dialog screenshots against versioned Windows references. |
| `npm.cmd run test:visual:update` | Regenerate visual references after an intentional design change; inspect images before committing. |

Use `dev` for local development. `build` followed by `start` allows production-mode rendering checks, but sign-in/registration in that mode require a trusted Vercel origin. E2E runs provide their own test configuration; a normal local `start` does not use that configuration.

## Testing and CI

### API tests

After creating and migrating `b2b_test`, run inside `api`:

```powershell
npm.cmd run check
npm.cmd run check:openapi
npm.cmd test
npm.cmd run build
```

`api/src/test/index.test.ts` is the suite entry point. Tests combine isolated functions, HTTP requests through Supertest, and PostgreSQL integration. Modules share fixtures/helpers; `app.test.ts` covers HTTP infrastructure.

Tests reset data in `b2b_test`. Migration tests create temporary schemas in that database. Do not point test execution at databases containing data you need to preserve.

Application logs are muted by default during tests. To enable them for diagnostics:

```powershell
$env:TEST_LOGS = '1'
npm.cmd test
Remove-Item Env:TEST_LOGS
```

### Browser tests

With Docker running and `b2b_e2e` migrated, run inside `web`:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright prepares fixtures and starts an API on `3101` and a production-mode frontend on `3100`. Do not start these servers manually. They use `b2b_e2e` and the `.next-e2e` build directory, separate from development.

The E2E seed resets that database and creates `customer@example.com` and `admin@example.com`, both using the fixture password `E2EPassword123!`. These fixtures do not create accounts in development or production databases.

Coverage includes authentication, administrative authorization, profiles, wishlists, cart persistence, checkout, competition for the last stock unit, lost-response recovery, order history, and the design system. Failure context, screenshots, and traces are saved under `web/test-results`.

### GitHub Actions

The [CI workflow](.github/workflows/ci.yml) runs on pushes to `main` and pull requests:

- **Frontend checks:** dependency installation, lint, and build.
- **API checks:** isolated PostgreSQL, type checks, OpenAPI validation, migrations, tests, and build.
- **Browser and design system checks:** both applications, Chromium, migrations in `b2b_e2e`, and Playwright; failure artifacts are uploaded to GitHub.
- **Visual regression checks:** Windows and Chromium screenshot comparisons for the static component catalog, without an API or database. Reference images are committed, not regenerated in CI.

## Database

`b2b`, `b2b_test`, and `b2b_e2e` separate development, API integration tests, and browser tests. Performance benchmarks use a dedicated local database, `b2b_performance`.

[`api/migrations`](api/migrations) covers the catalog, orders, accounts/sessions, product details, authentication/registration limits, idempotency, simulated payments, the order-history index, and ecommerce expansion.

The runner records migration names in `schema_migrations`, sorts execution, uses one transaction per migration, and acquires an advisory lock to coordinate concurrent runners. Repeated execution applies only unrecorded migrations. Subsequent schema changes should use new migration files.

Persistence uses primary/foreign keys, `UNIQUE` and `CHECK` constraints, parameterized SQL, and a bounded connection pool with timeouts. The `orders_customer_created_id_idx` index supports customer history ordered by date and ID. Query-plan analysis uses `EXPLAIN ANALYZE`, buffers, and sequential/index scan comparisons.

Inspect local tables and migration history from the repository root:

```powershell
docker compose exec db psql -U b2b -d b2b -c "\dt"
docker compose exec db psql -U b2b -d b2b -c "SELECT name, applied_at FROM schema_migrations ORDER BY name;"
```

`api/scripts/baseline.sql` supports legacy databases whose existing schema was verified before migration tracking was introduced. It is not part of a fresh installation: use the migration runner for an empty database.

## Security

Implemented controls include:

- Argon2id password hashing; random session tokens stored as hashes with a one-hour expiry.
- `HttpOnly`, `SameSite=Lax` session cookies, with `Secure` in production. Sign-out revokes the API session and removes the cookie.
- Session authentication, role checks, and resource ownership checks. Hiding links does not replace API authorization.
- Persistent sign-in/registration attempt limits and origin information forwarded by the trusted server.
- A required internal API key in production, separate from user sessions.
- Zod validation, parameterized queries, a 16 KB JSON body limit, and centralized error handling.
- Security headers and a per-request nonce-based CSP. Nonce-bearing HTML is not shared through caches; style attributes remain allowed for popup positioning.
- TLS to Supabase with validation through the public certificate at `api/certs/supabase-ca.crt`.
- Restricted logging and trace export that avoid request bodies, passwords, tokens, and SQL text.
- Git-ignored environment files and server-only API secrets.

Email verification, password recovery, and expanded session management are outside the current scope. Further trust-boundary review remains part of operational hardening.

The detailed contract is available in [`api/openapi.json`](api/openapi.json). The REST API uses validated pagination and distinct HTTP responses for invalid input, authentication failures, insufficient permissions, missing resources, conflicts, and service unavailability.

## Observability

| Signal | Implementation |
| --- | --- |
| Logs | JSON events with level, timestamp, service, environment, and request ID; trace context when a span is active. |
| Metrics | Request count/duration, active/idle pool connections, and connection waiters. |
| Traces | Local HTTP, Express, and PostgreSQL instrumentation exported over OTLP to the Collector and stored in Tempo. |

Request IDs are generated by the server. Metric labels use route patterns instead of user/order IDs to avoid unnecessary cardinality. `/metrics` is not mounted in production and its scrapes are excluded from HTTP request metrics.

### Start the local stack

From the repository root:

```powershell
docker compose --profile observability up -d prometheus grafana otel-collector
```

Compose dependencies also start Tempo and initialize its volume. Stop the regular API server to release port `3001`, then run inside `api`:

```powershell
npm.cmd run dev:trace
```

| Service | Access |
| --- | --- |
| API metrics | `http://127.0.0.1:3001/metrics` |
| Prometheus | [http://localhost:9090](http://localhost:9090) |
| Grafana | [http://localhost:3003](http://localhost:3003) |
| Collector | OTLP HTTP at `http://127.0.0.1:4318/v1/traces` |
| Tempo | Available to Grafana on the internal Compose network. |

Local Grafana credentials are `admin` / `local_observability_only`, as configured in `compose.yaml`. Prometheus and Tempo data sources are provisioned from files. Scraping targets `host.docker.internal:3001`, matching Docker Desktop networking.

In Grafana, select **Explore → Tempo**, choose a recent time range, and query:

```traceql
{ resource.service.name = "techstore-api" }
```

Example PromQL queries:

```promql
sum by (route) (rate(http_requests_total{job="techstore-api"}[5m]))
```

```promql
histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket{job="techstore-api"}[5m])))
```

The second query estimates p95 latency in seconds. Interpretation depends on traffic volume and the selected interval; idle services may have no useful samples.

API logs appear in the local terminal and Vercel function logs. To inspect Collector output:

```powershell
docker compose logs --tail=30 otel-collector
```

Tracing is enabled only by `dev:trace`, which rejects production/Vercel execution. Next.js tracing, sampling, final dashboards, alerts, and controlled incident scenarios remain planned. Do not use `docker compose down -v` as a routine restart: it also removes database and observability volumes.

## Deployment

The application uses two Vercel projects with independent root directories and a Supabase PostgreSQL database:

| Component | Configuration |
| --- | --- |
| Frontend | Root Directory `web`, Next.js framework. [Live application](https://fullstack-app-ogsd.vercel.app/). |
| API | Root Directory `api`, Express framework; `api/server.ts` entry point, `iad1` region in `api/vercel.json`. |
| Database | Supabase PostgreSQL, configured in North Virginia, `us-east-1`. |

Main environment variables:

| Variable | API | Frontend |
| --- | --- | --- |
| `DATABASE_URL` | Environment-specific PostgreSQL connection. | Not required. |
| `API_INTERNAL_KEY` | Required in production; 64 hexadecimal characters. | Same value as the corresponding API; server-only. |
| `API_URL` | Not required. | Published API URL. |
| `NODE_ENV` | `production` for deployment. | Managed by Next.js/Vercel. |
| `HOST` / `PORT` | Local server; defaults to `127.0.0.1:3001`. | Default local port is `3000`. |

The public CA certificate is included in the function bundle. Database passwords and private connection URLs are not published. Special characters in passwords must be encoded correctly in connection URLs.

Before deploying code that requires a new migration, configure the private `api/.env.production.local` file and run **inside `api`**:

```powershell
node --env-file=.env.production.local --import=tsx src/migrate.ts
```

Then deploy and verify the application and API readiness using the appropriate internal authentication. Migrations are not run automatically when a request reaches a function.

Seeds change the connected database directly, so data changes do not require a Git push to become visible. Code changes require a commit and a new deployment. Do not reuse local/E2E fixture credentials in production.

## Current Limitations and Planned Improvements

| Area | Remaining work |
| --- | --- |
| Order lifecycle | Shipping, refunds, and additional fulfillment states; cancellation and optional reservation expiration are implemented. |
| Background processing | Production worker hosting and operational monitoring; a PostgreSQL outbox/audit worker with bounded retries and replay is implemented. |
| Frontend quality | Remaining manual accessibility reviews, production performance measurements, and cache/invalidation review. |
| Operations | Local backup/restore and catalog load exercises completed; deploy/recovery procedures documented. Production recovery/rollback drills and representative capacity limits remain. |
| Observability | End-to-end Next.js/API/database traces, sampling, completed dashboards, service objectives, alerts, and incident validation. |

Payments remain simulated. Real shipping/logistics and image uploads are not implemented. Editorial content and the newsletter section are visual content without an integrated publishing or subscription service.

## Additional Documentation

- [Setup and operational notes](SETUP.md).
- [Design system](web/DESIGN-SYSTEM.md).
- [Data freshness and cache policy](web/CACHING.md).
- [Frontend performance measurements](web/PERFORMANCE.md).
- [Visual foundations](web/styles/DESIGN-FOUNDATIONS.md).
- [OpenAPI contract](api/openapi.json).
- [Order lifecycle, reservations, and worker operations](api/ORDER-LIFECYCLE.md).
- [Local database backup and restore](api/BACKUP-RESTORE.md).
- [Local catalog load tests and measurements](api/LOAD-TESTING.md).
- [CI pipeline](.github/workflows/ci.yml).
- [Deployment, smoke checks, and recovery](DEPLOYMENT.md).
- [Local observability and tested alert rules](observability/README.md).
