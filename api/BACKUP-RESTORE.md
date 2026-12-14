# Local PostgreSQL backup and restore

## Scope

This procedure backs up the local PostgreSQL 17 development database `b2b` and restores it to the separate `b2b_restore` database. It does not overwrite the source database. It does not validate Supabase backups, production recovery, off-machine storage, or recovery-time commitments.

Run Docker commands from the repository root. `.backups/` is ignored by Git because database dumps may contain account data and session hashes.

## Create and copy the backup

```powershell
New-Item -ItemType Directory -Path .backups -Force | Out-Null
docker compose exec -T db pg_dump -U b2b -d b2b -Fc -f /tmp/b2b-backup.dump
docker compose exec -T db ls -lh /tmp/b2b-backup.dump
docker compose cp db:/tmp/b2b-backup.dump .backups/b2b-backup.dump
Get-Item .backups/b2b-backup.dump
```

`-Fc` produces a custom-format PostgreSQL archive. The binary dump stays in files; do not send its bytes through a PowerShell text pipeline. Check that each command succeeds before proceeding. The destination directory must exist. When running from `api`, use `../.backups/b2b-backup.dump` as the copy destination, or an absolute path.

For future exercises, choose a distinct filename rather than overwriting the only known good backup. A copy on the same computer is useful for this exercise but is not an independent disaster-recovery backup.

## Restore into a new database

```powershell
docker compose exec -T db createdb -U b2b b2b_restore
docker compose exec -T db pg_restore -U b2b -d b2b_restore --no-owner --no-privileges --exit-on-error /tmp/b2b-backup.dump
docker compose exec -T db psql -U b2b -d b2b_restore -c "\dt"
```

`pg_restore` may produce no output on success. Its exit code must be zero. If the destination database already exists, stop and use another new database name; this procedure does not delete an existing database. Roles and grants are deliberately not restored, so this exercise does not prove production permissions can be recovered.

To restore from the host copy after the temporary container file has disappeared, copy it back first:

```powershell
docker compose cp .backups/b2b-backup.dump db:/tmp/b2b-backup.dump
```

## Check restored data

Compare the following query in `b2b` and `b2b_restore`:

```sql
SELECT 'users' AS table_name, count(*) FROM users
UNION ALL SELECT 'products', count(*) FROM products
UNION ALL SELECT 'orders', count(*) FROM orders
UNION ALL SELECT 'order_items', count(*) FROM order_items;
```

Counts should match if the source did not change after the backup. Matching counts alone do not prove every value is identical. Restore success also reinstates database constraints; check the restored relationships explicitly:

```sql
SELECT count(*) AS orphan_items
FROM order_items oi
LEFT JOIN orders o ON o.id = oi.order_id
LEFT JOIN products p ON p.id = oi.product_id
WHERE o.id IS NULL OR p.id IS NULL;
```

Expected result: zero.

## Read-only application smoke check

From `api`, run this against the restored local database without editing environment files:

```powershell
@'
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './src/app.ts';

const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('This check requires a local database.');
}
url.pathname = '/b2b_restore';
const { app, close } = buildApp(url.toString());
try {
  const response = await request(app).get('/products');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.items));
  console.log('Restored database API check passed.');
} finally {
  await close();
}
'@ | node --env-file=.env --import=tsx --input-type=module
```

This invokes the real product route in process with Supertest. It does not start a persistent server or exercise browser authentication, checkout writes, or every restored table.

## Exercise evidence — 2026-12-14

- User reported a 33 KiB archive inside the container and completed its copy to the host.
- Restore into `b2b_restore` produced 17 tables.
- User confirmed matching counts for users, products, orders, and order items.
- Orphan order-item query returned zero.
- User reported completing the read-only API smoke command without an error.
- Dump/restore elapsed times, a checksum of the archive, full value comparisons, and an independent off-machine restore were not recorded.

RPO describes the acceptable time span of data loss; RTO describes the acceptable recovery duration. Neither a production RPO nor a measured recovery-time objective has been established by this exercise. Define targets, record backup age and timed restoration results, and validate production-specific storage and permissions before making those commitments.
