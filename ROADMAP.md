# Project roadmap

## Current release

The current release is complete within the agreed scope as of 2026-12-17. Further development is paused. The application is deployed, and CI checks passed for the latest published implementation and project documentation. The remaining items below are future options and operational limits, not release commitments.

## Delivered

- Responsive Next.js storefront with an API-backed catalog and localized loading/error states.
- Express/TypeScript API organized by feature, with controllers, services, repositories, validated configuration, and an OpenAPI contract.
- PostgreSQL persistence, versioned migrations, constraints, parameterized queries, and a customer order-history index.
- Registration, login/logout, hashed passwords/session tokens, profile updates, administrative roles, ownership checks, and persistent authentication attempt limits.
- Persistent customer carts, guest-cart merge, wishlists, and product administration.
- Transactional checkout, conditional stock updates, customer-scoped idempotency, and recovery from uncertain checkout responses.
- Order history/details, simulated payment events, atomic cancellation, optional reservation expiration, and a transactional outbox/audit worker with bounded retries.
- Reusable design-system components, a component catalog, browser accessibility checks, and visual regression coverage.
- API integration tests, Playwright browser tests, type checks, lint, OpenAPI validation, builds, and GitHub Actions CI.
- Deployment on Vercel with Supabase PostgreSQL, internal API authentication, security headers, and server-only secrets.
- Local backup/restore validation, isolated catalog load tests, deployment smoke checks, and recovery procedures.
- Local structured logs, HTTP/pool metrics, distributed Next.js/API/PostgreSQL traces, explicit sampling, and log/trace correlation.
- Tested Prometheus alert rules, local Alertmanager delivery/recovery, and a database outage check covering catalog fallback, diagnosis, and recovery.

## Operational limits

- Payments are simulated. No real charges, refunds, shipping, or logistics integrations are provided.
- Timed reservations remain disabled in production until a worker or reliable scheduler is hosted. Audit/outbox processing also requires a worker.
- Monitoring and tracing were validated locally. Production monitoring and external alert notifications are not configured.
- Backup restoration and capacity measurements were performed locally. Production recovery/rollback drills and representative production capacity limits have not been established.
- Automated accessibility checks do not establish WCAG conformance. Further manual keyboard and screen-reader review remains possible.
- Product images are local assets; uploads and external media storage are not implemented. Newsletter/editorial sections have no publishing or subscription integration.

## Deferred or optional work

- Checkout/payment business spans and dedicated checkout outcome metrics: skipped for this release.
- Additional Grafana dashboards: deferred.
- Agreed availability/latency objectives and further controlled latency incidents.
- A separate check of unsampled-parent suppression.
- Production performance measurements, broader accessibility review, and further security trust-boundary review.
- Production worker hosting, recovery exercises, and operational monitoring if production scope expands.
- GraphQL catalog access as an optional API extension.

Password recovery, email verification, expanded session management, and a real payment provider are outside the current scope.

## Documentation

- [Project overview](README.md)
- [Local setup and commands](SETUP.md)
- [Deployment and recovery](DEPLOYMENT.md)
- [Local observability and validation records](observability/README.md)
- [Order lifecycle and worker operation](api/ORDER-LIFECYCLE.md)
- [Backup and restore](api/BACKUP-RESTORE.md)
- [Catalog load testing](api/LOAD-TESTING.md)
