# Deployment and recovery runbook

## Architecture and release record

The frontend (`web`) and API (`api`) are independent Vercel projects. The API uses Supabase PostgreSQL and bundles the public CA certificate through `api/vercel.json`; the API region is `iad1`. The public application is https://fullstack-app-ogsd.vercel.app/ and the API origin is https://fullstack-app-pi-one.vercel.app/.

For each release, record the Git SHA, both Vercel deployment identifiers/URLs, the last applied migration, the previous compatible deployments, environment/feature-flag changes without secret values, and smoke-check results. Retain these references before promotion. A green CI run is evidence for tested code; it is not proof that production configuration and connectivity are correct.

## Before publication

1. Use a reviewable commit/branch and require the CI jobs to pass: API types/tests/build/OpenAPI, frontend lint/build, browser tests, and visual comparisons. The existing CI validates migrations in isolated PostgreSQL; it does not migrate Supabase.
2. Check production variable presence privately. API: `DATABASE_URL`, `API_INTERNAL_KEY`; frontend: `API_URL`, matching server-only `API_INTERNAL_KEY`. Preserve verified PostgreSQL TLS and the bundled CA. Do not publish or paste environment values into release notes.
3. Keep `ORDER_RESERVATIONS_ENABLED` absent or `0` until a worker/scheduler is provisioned. Existing reservations still require expiration processing even if new timed reservations are disabled. Outbox records remain durable while the audit worker is stopped.
4. Review pending migrations and compatibility with both currently running code and the rollback target. Obtain and verify an appropriate database recovery point before production schema/data changes. The completed local restore exercise is not a verified production backup.
5. Identify whether a push to `main` automatically publishes either Vercel project. Git-triggered deployments can start independently and do not wait for these instructions or necessarily for GitHub CI. Do not push an incompatible API/frontend change to auto-promoting production projects and assume publication order is guaranteed.

## Database, API, then frontend

For additive database/API changes, use this order:

1. Apply reviewed migrations while the existing release remains compatible. Inside `api`:

   ```powershell
   node --env-file=.env.production.local --import=tsx src/migrate.ts
   ```

   Stop if the command exits with an error. Existing shell environment variables override environment files; confirm the target privately before execution. The runner uses an advisory lock, records migration filenames, and commits each migration separately. Earlier migrations remain committed if a later migration fails. Fix with a reviewed follow-up migration; do not edit already-applied SQL or delete migration-history records.

2. Publish/promote the API and validate API-only smoke checks.
3. Publish/promote the frontend only after the required API is serving its new contract.
4. Validate the complete application and retain deployment/migration references.

For changes that cannot safely be published in that sequence, split the release: first expand the schema and deploy an API that supports old and new clients, then deploy the client, and remove obsolete contracts in a later release. Alternatively, use reviewed manual promotion controls for the two projects. Preview deployments need a separately configured database and keys; sharing production data does not make a preview environment isolated.

For the order-lifecycle release, migrations 016–018 must precede application code. The new frontend requires `orderStatus` and `reservationExpiresAt`. An older API that omits those fields cannot serve that frontend. Reverting code does not undo cancelled/expired orders, stock restoration, or migrations. Treat a pre-lifecycle API as incompatible unless explicitly validated against the current data and workflows.

## Automated read-only smoke checks

The Node script uses only GET requests, has request timeouts, disables redirects, prints no keys or response bodies, and returns a nonzero exit code on failure. The internal key is sent only to the explicitly supplied API origin, never the frontend. HTTPS deployment checks require a private `API_INTERNAL_KEY`; public URLs may be passed as command arguments.

From `api`, production API-only check:

```powershell
node --env-file=.env.production.local scripts/smoke-deployment.mjs --api-url https://fullstack-app-pi-one.vercel.app
```

After publishing the frontend:

```powershell
node --env-file=.env.production.local scripts/smoke-deployment.mjs --api-url https://fullstack-app-pi-one.vercel.app --web-url https://fullstack-app-ogsd.vercel.app
```

Expected checks:

- Missing internal key → API returns 401 (when the script has a key configured).
- Authenticated `/health` → 200 and `status: ok`.
- Authenticated `/ready` → 200 and `status: ready`.
- Authenticated catalog query → 200 with the expected array shape.
- Internal key but no user session on `/orders` → 401.
- Homepage/login → HTML 200; homepage does not contain the known catalog-unavailable fallback.

`/ready` uses `SELECT 1`, so it does not prove every table, index, or new schema field exists. The catalog query exercises real persistence, but full order-contract/authentication verification remains part of browser/manual checks. Frontend HTML checks are not a replacement for Playwright or a visual review. Deployment protection, redirects, or incorrect URLs can fail a smoke check and need investigation rather than bypassing authentication.

## Manual post-deploy verification

Use a controlled account and test product when deliberately verifying writes. Sign in, open the catalog, read account/order details, and sign out. If the release changes checkout/cancellation, explicitly test an unpaid order, cancel it once, reload its details, and verify stock/history. These actions write data; the smoke script does not perform them automatically. Production payment simulation, metrics, and development tracing endpoints remain unavailable by design.

Check errors/request IDs in Vercel API logs. Check frontend logs when the catalog falls back while the page still returns 200. Do not interpret an anonymous API 401 as database failure: the internal key protects health/readiness too. A 503 readiness response requires database/TLS/configuration investigation.

## Application rollback

1. Preserve deployment identifiers, error/request IDs, and the failing feature. Decide whether the known previous application is compatible with the current schema, data, environment values, and the other project. If not, prefer a forward fix or a controlled maintenance plan.
2. Stop further incompatible releases. If rollback concerns reservation processing, coordinate the worker and flag without abandoning existing reservations.
3. Roll back the frontend first when the new frontend depends on a new API contract. Keep the API version that still supports the previous frontend until that frontend is live and checked. Roll back the API only when its target is independently compatible with the current database and frontend. Do not automatically roll back both projects to unrelated “previous” versions.
4. In the appropriate Vercel project's **Deployments/production deployment**, use the available **Instant Rollback** action and verify the eligible target and domains before confirmation. Eligibility depends on plan and retained deployments. Vercel rollback restores a deployment; it does not reverse database changes. Its environment/build configuration can be stale relative to settings changed later. After rollback, verify whether production-domain auto-assignment is disabled; use the documented promotion/undo flow for the corrected release. [Vercel rollback documentation](https://vercel.com/docs/instant-rollback).
5. Rerun API/frontend smoke checks and the affected user workflow. Record the final application SHAs, migration level, and incident outcome.

If no safe target is available, revert/fix code on a branch, run CI, and deploy a new compatible build. A Git revert creates a new code release; it does not remove data or reverse migrations. Never drop lifecycle constraints or restore an old database merely to make incompatible application code start.

## Data recovery

Use [the local restore procedure](api/BACKUP-RESTORE.md) to practice. For a production data incident, first isolate writes as appropriate, restore into a separate database, verify data/constraints/application compatibility, and plan connection cutover and reconciliation of writes after the backup. Restoring a backup can lose later data; an application rollback normally leaves the database intact. Do not overwrite the live database as an incidental deployment step.

Production backup retention, off-machine recovery, a staging recovery drill, and measured RPO/RTO are still pending. No production restore or Vercel rollback drill was performed while writing this runbook.

## Validation record

### Production read-only smoke check — 2026-12-14

The user ran the script against the published API and frontend and reported all seven checks passing: rejection of missing internal authentication, API liveness, database readiness, catalog query, rejection of orders without a user session, storefront HTML/catalog availability, and sign-in page HTML. The script finished with `Deployment smoke checks passed.` This validates those read paths and authentication boundaries at the time of execution. It does not claim checkout writes, a new deployment, a rollback drill, or production data restoration.

### Local script verification

On 2026-12-14 the read-only smoke script passed `/health`, `/ready`, `/products`, and unauthenticated-order rejection against the isolated local load API on port 3004. A second invocation also passed storefront/login HTML checks against the existing local frontend on port 3000. Internal-key checks were independently verified using a temporary API on an OS-assigned loopback port, a public fixture key, and the local `b2b_load` database; the temporary server was closed after the check. The existing frontend's own API configuration was not changed to the load API, so those HTML checks do not demonstrate a single isolated full-stack deployment. Production behavior described above is a procedure, not a claim of a newly executed deployment or rollback. The previously reported production cancellation check belongs to the order-lifecycle release.
