# Techstore — Production-Style Full-Stack Ecommerce

[![CI](https://github.com/ahcfonseca/fullstack-app/actions/workflows/ci.yml/badge.svg)](https://github.com/ahcfonseca/fullstack-app/actions/workflows/ci.yml)

**[Live application](https://fullstack-app-ogsd.vercel.app/)** · **[OpenAPI contract](api/openapi.json)** · **[CI workflow](.github/workflows/ci.yml)**

Techstore is an end-to-end ecommerce application built to demonstrate production-style product engineering: a responsive Next.js storefront, an Express/TypeScript API, and PostgreSQL, with transactional checkout, stock concurrency control, idempotent order creation, secure sessions, automated API and browser tests, CI, and observability.

Payments are simulated; no real payment provider is integrated.

![Techstore storefront with responsive navigation, featured headphones, and product catalog](docs/images/storefront-desktop.png)

## What this project demonstrates

- **Transactional commerce:** one database transaction per order, conditional stock updates, consistent product ordering to reduce deadlock risk, and rollback on failure.
- **Safe retries:** customer-scoped idempotency keys prevent duplicate orders and duplicate stock deductions when a checkout response is lost.
- **Secure accounts:** Argon2id password hashing, hashed session tokens, role and ownership checks, Zod validation, security headers, and a nonce-based Content Security Policy.
- **Frontend engineering:** Next.js App Router, Server Components, Server Actions, a reusable design system, accessible interaction patterns, and localized loading/error states.
- **Quality gates:** API integration tests against isolated PostgreSQL, Playwright browser flows, OpenAPI validation, visual regression checks, and GitHub Actions CI.
- **Operability:** structured logs, health/readiness endpoints, Prometheus metrics, OpenTelemetry traces, Tempo, and Grafana.

## Hardest problems solved

### Competing for the last unit

Checkout does not trust stock read earlier by the frontend. It revalidates prices and availability and performs database-enforced conditional stock updates inside the order transaction. Browser tests cover competition for the last stock unit.

### Recovering from a lost checkout response

If the server creates an order but the client never receives the response, retrying with the same customer-scoped idempotency key returns the original order instead of creating a second one or deducting stock again. The frontend retains the key while the outcome is uncertain.

### Keeping carts useful without reserving stock

Guest carts live in tab memory; authenticated carts are persisted and guest items are merged on sign-in. Carts store only product IDs and quantities, so prices and availability are always revalidated at checkout.

### Preserving order history

Deactivating a product prevents new purchases without deleting previous orders. Order items retain purchase-time prices, and cancellation atomically restores stock.

## Explore the application

| Route | Purpose |
| --- | --- |
| `/` | Homepage and product catalog |
| `/login`, `/register` | Sign-in and registration |
| `/checkout` | Order review and submission |
| `/account` | Authenticated profile |
| `/orders`, `/orders/[id]` | Order history and details |
| `/wishlists`, `/wishlists/[id]` | Wishlists and saved products |
| `/admin/products` | Product administration |
| `/design-system` | Component variants, states, and usage guidelines |

## Features

| Area | Capabilities |
| --- | --- |
| Storefront | Responsive homepage and API-backed catalog with images, descriptions, and prices |
| Accounts | Registration, sign-in, sign-out, sessions, and profile updates |
| Cart | Add/remove products, adjust quantities, account synchronization, and guest-cart merge on sign-in |
| Checkout | Stock validation, transactional order creation, and lost-response recovery |
| Orders | Paginated history, details, purchase-time prices, separate order/payment states, and atomic cancellation with stock restoration |
| Wishlists | Create/delete lists, search products, and add/remove items |
| Administration | Create/edit products, deactivate/reactivate listings, and adjust stock |
| Design system | Semantic tokens, reusable components, a visual catalog, and interaction tests |
| Diagnostics | Health, readiness, structured logs, metrics, and local tracing |

Private operations are scoped to the authenticated user. Public registration always creates a customer account and cannot grant administrator permissions.

## Technology stack

Exact installed versions are recorded in each application's `package-lock.json`.

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Server Components, Server Actions |
| Backend | Node.js 24, TypeScript, Express 5, `tsx` |
| Persistence | PostgreSQL 17 locally, `pg`, parameterized SQL, versioned SQL migrations |
| Validation | Zod on backend and frontend, including API response validation |
| Authentication | Argon2id, `node:crypto` random tokens and session hashes |
| HTTP security | Helmet, secure cookies, Content Security Policy |
| Styling | CSS Modules, semantic CSS variables, Tailwind CSS 4, Inter via `next/font` |
| API testing | `node:test`, `node:assert/strict`, Supertest, isolated PostgreSQL |
| Browser testing | Playwright with Chromium |
| Contracts and quality | TypeScript, ESLint, OpenAPI, Redocly CLI |
| Local infrastructure | Docker Compose |
| CI | GitHub Actions |
| Hosting | Vercel for frontend and API; Supabase for PostgreSQL |
| Observability | JSON logs, `prom-client`, Prometheus, OpenTelemetry Collector, Tempo, Grafana |

## Architecture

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

Keeping the API separate from the frontend makes the HTTP contract explicit, allows the API to be tested independently, and keeps business rules and transactions out of UI code.

### Code organization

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
│   │   ├── ui/                    # Reusable design-system primitives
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

Services do not depend on Express request/response objects. `app.ts` composes dependencies and allows tests to construct the application without opening a port.

### Key decisions

- **Explicit SQL without an ORM:** repositories keep queries, locking, and transaction behavior directly visible and controllable.
- **Integer monetary values:** prices and totals are stored in cents, with supported limits checked before persistence.
- **Database-enforced stock updates:** checkout uses conditional updates; products are processed in a consistent order to reduce deadlock risk.
- **One transaction per order:** stock changes, order creation, line items, and persisted cart cleanup share a connection. Failures roll back the operation.
- **Customer-scoped idempotency:** retrying the same checkout retrieves its original order. The frontend retains the key while an outcome is uncertain.
- **Simulated payments:** an adapter supports confirmation, failure, timeout, and repeated events. The simulation endpoint requires administrator access and is not mounted in production.
- **Preserved order history:** deactivated products cannot be purchased again, but previous orders remain available with purchase-time prices.
- **Carts do not reserve stock:** checkout revalidates prices and availability.
- **Cart concurrency:** writes within a tab are serialized; across tabs/devices, the last completed replacement wins. Limits are 20 distinct products and 100 units per product.
- **Context API for shared state:** cart state uses React Context without adding Redux or Zustand.
- **No shared cache for private data:** API clients use `no-store`, and mutations revalidate affected pages.
- **Localized failures:** catalog unavailability does not prevent the rest of the homepage from rendering.
- **Local image assets:** PostgreSQL stores image paths and Next.js serves files from `web/public/images`. Uploads and external media storage are not implemented.

### Design system

The system uses semantic tokens and CSS Modules. Components include Button, ButtonLink, TextField, Textarea, Select, Checkbox, Dialog, Menu, Tabs, Table, Pagination, Feedback, and Skeleton/LoadingState. UI primitives do not own business rules.

The `/design-system` catalog documents variants, states, and usage. Tests cover accessible associations, focus, keyboard interactions, responsive layout, and reduced motion. Automated checks do not replace manual screen-reader evaluation or establish WCAG conformance.

See the [component contracts](web/DESIGN-SYSTEM.md) and [visual foundations](web/styles/DESIGN-FOUNDATIONS.md).

## Run locally

See the [development guide](SETUP.md) for prerequisites, installation, environment configuration, and commands.

## Testing and CI

### API tests

After creating and migrating `b2b_test`, run inside `api`:

```bash
npm run check
npm run check:openapi
npm test
npm run build
```

`api/src/test/index.test.ts` is the suite entry point. Tests combine isolated functions, HTTP requests through Supertest, and PostgreSQL integration. Modules share fixtures/helpers; `app.test.ts` covers HTTP infrastructure.

Tests reset data in `b2b_test`. Migration tests create temporary schemas in that database. Do not point test execution at databases containing data you need to preserve.

Application logs are muted by default during tests. Set `TEST_LOGS=1` in the shell environment to enable them for diagnostics.

### Browser tests

With Docker running and `b2b_e2e` migrated, run inside `web`:

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright prepares fixtures and starts an API on `3101` and a production-mode frontend on `3100`. Do not start these servers manually. They use `b2b_e2e` and the `.next-e2e` build directory, separate from development.

The E2E seed resets that database and creates customer and administrator fixtures. These fixtures do not create accounts in development or production databases. See [SETUP.md](SETUP.md#testing) for fixture preparation and test setup.

Coverage includes authentication, administrative authorization, profiles, wishlists, cart persistence, checkout, competition for the last stock unit, lost-response recovery, order history, and the design system. Failure context, screenshots, and traces are saved under `web/test-results`.

### GitHub Actions

The [CI workflow](.github/workflows/ci.yml) runs on pushes to `main` and pull requests:

- **Frontend checks:** dependency installation, lint, and build.
- **API checks:** isolated PostgreSQL, type checks, OpenAPI validation, migrations, tests, and build.
- **Browser and design-system checks:** both applications, Chromium, migrations in `b2b_e2e`, and Playwright; failure artifacts are uploaded to GitHub.
- **Prometheus alert checks:** configuration validation, synthetic firing/recovery tests, and Alertmanager configuration validation.
- **Visual regression checks:** Windows and Chromium screenshot comparisons for the static component catalog, without an API or database. Reference images are committed, not regenerated in CI.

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

- **Logs:** structured JSON with request IDs and active trace IDs, allowing a log entry to be correlated with its distributed trace.
- **Metrics:** HTTP request count/duration and database pool activity/waiters, collected by Prometheus.
- **Distributed tracing:** locally validated Next.js → Express → PostgreSQL traces, exported through the OpenTelemetry Collector to Tempo and explored in Grafana.
- **Sampling:** explicit parent-based sampling in both local services preserves the upstream decision and samples all new root traces.
- **Alerts:** tested rules for API unavailability, sustained 5xx errors, and elevated p95 latency, with a minimum-traffic guard for error/latency rules. Local Alertmanager delivery and recovery were verified through an API unavailability drill.

Metric labels use normalized routes. Trace export filters sensitive data, and the metrics endpoint is absent in production. Tracing and monitoring are configured for local use; production observability and external notifications are outside the current scope.

See the [observability guide](observability/README.md) for startup commands, TraceQL queries, sampling, log correlation, and alert validation.

## Deployment

The [live application](https://fullstack-app-ogsd.vercel.app/) runs on Vercel, with separate frontend (`web`) and API (`api`) projects. PostgreSQL is hosted on Supabase in North Virginia (`us-east-1`); the API uses Vercel's `iad1` region.

Server-side API clients use an internal key kept out of browser JavaScript. Database connections validate TLS using the bundled public CA certificate. Secrets are supplied through environment configuration. Migrations are applied explicitly before deploying dependent code.

See the [deployment runbook](DEPLOYMENT.md) for configuration, smoke checks, and recovery procedures.

## Current limitations and roadmap

The current release is complete within its agreed scope. See [ROADMAP.md](ROADMAP.md) for delivered capabilities, operational limits, and deferred options.

| Area | Remaining work |
| --- | --- |
| Order lifecycle | Shipping, refunds, and additional fulfillment states; cancellation and optional reservation expiration are implemented |
| Background processing | Production worker hosting and operational monitoring; a PostgreSQL outbox/audit worker with bounded retries and replay is implemented |
| Frontend quality | Remaining manual accessibility reviews, production performance measurements, and cache/invalidation review |
| Operations | Local backup/restore and catalog load exercises completed; deploy/recovery procedures documented. Production recovery/rollback drills and representative capacity limits remain |
| Observability | Remaining dashboards, agreed service objectives, and additional incident drills; local distributed tracing, sampling, log correlation, and alert delivery/recovery are implemented |

Payments remain simulated. Real shipping/logistics and image uploads are not implemented. Editorial content and the newsletter section are visual content without an integrated publishing or subscription service.

## Additional documentation

- [Development guide and command reference](SETUP.md)
- [Design system](web/DESIGN-SYSTEM.md)
- [Data freshness and cache policy](web/CACHING.md)
- [Frontend performance measurements](web/PERFORMANCE.md)
- [Visual foundations](web/styles/DESIGN-FOUNDATIONS.md)
- [OpenAPI contract](api/openapi.json)
- [Order lifecycle, reservations, and worker operations](api/ORDER-LIFECYCLE.md)
- [Local database backup and restore](api/BACKUP-RESTORE.md)
- [Local catalog load tests and measurements](api/LOAD-TESTING.md)
- [CI pipeline](.github/workflows/ci.yml)
- [Deployment, smoke checks, and recovery](DEPLOYMENT.md)
- [Local observability and tested alert rules](observability/README.md)
