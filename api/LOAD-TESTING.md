# Local catalog load tests

## Scope and isolation

The scenario reads the first 20 products from `GET /products?limit=20&offset=0`. It does not create orders, authenticate users, reserve stock, or call production. The load seed permits only the local `b2b_load` database. The k6 script permits only HTTP localhost/loopback or Docker Desktop's `host.docker.internal`, on port 3004, and disables redirects.

This is a small, warmed catalog workload with 1,000 synthetic products. Results are local observations, not a production capacity guarantee, a maximum sustainable throughput, or an application-wide SLO.

## Prepare the API

At the repository root, create the dedicated database if it does not already exist:

```powershell
docker compose exec -T db createdb -U b2b b2b_load
```

Create `api/.env.load` (ignored by Git):

```dotenv
NODE_ENV=development
DATABASE_URL=postgres://b2b:local_dev_only@127.0.0.1:5432/b2b_load
HOST=127.0.0.1
PORT=3004
ORDER_RESERVATIONS_ENABLED=0
```

These are the public local Compose credentials, not production credentials. Existing shell variables override Node environment files; remove stale overrides before starting the load API. Do not reuse a server attached to a different database.

From `api`:

```powershell
node --env-file=.env.load --import=tsx src/migrate.ts
node --env-file=.env.load --import=tsx src/seed-load.ts
npm.cmd run build
node --env-file=.env.load dist/server.js
```

The seed inserts 1,000 `LOAD-` products, skips existing SKUs without updating them, and analyzes the table. It does not truncate data. The API uses compiled code without a watcher, but keeps development configuration and the local metrics endpoint. Request logging remains enabled. The regular application on port 3001 can remain running; close unrelated heavy workloads for repeatable measurements.

## Closed-model baseline

Keep the API running. In another terminal **inside `api`**:

```powershell
Get-Content -Raw tests/load/catalog.js | docker run --rm -i grafana/k6:2.4.0 run -
```

The default is five virtual users for 30 seconds, each waiting one second after a request. Compare 20 and 50 users by adding `--vus 20` or `--vus 50` after `run`. Relative paths above assume `api`, not the repository root. From the root, prefix the file path with `api/`.

## Fixed arrival rate

```powershell
Get-Content -Raw tests/load/catalog.js | docker run --rm -i -e ARRIVAL_RATE=100 grafana/k6:2.4.0 run -
```

Repeat with 250, then 500 only after the previous stage passes. The script accepts integer arrival rates from 1 to 500. Each scenario lasts 30 seconds, preallocates 20 VUs, and can grow to 100 VUs. It omits the closed-model sleep because the arrival-rate executor already schedules iteration starts. One iteration performs one HTTP request.

The setup request checks that the server returns seeded fixtures. It contributes to HTTP metrics but not iteration checks. Scheduling boundaries can produce a small difference from `rate × duration`; use the actual report counts. Summary throughput includes setup and shutdown time. An API latency slowdown, generator resource pressure, or too few available VUs can cause dropped iterations, so a drop alone does not identify a database bottleneck.

Initial exercise thresholds:

- HTTP failures below 1%.
- HTTP duration p95 below 500 ms.
- All status/body checks pass.
- Zero dropped iterations in fixed-arrival mode.

These were chosen as initial local acceptance criteria, not derived from production requirements. Failed criteria cause a nonzero k6 exit code. Do not raise thresholds solely to make a failed run pass.

## Sample the database pool

In another `api` terminal, start sampling just before k6:

```powershell
node scripts/sample-load-pool.mjs
```

The sampler polls `http://127.0.0.1:3004/metrics` approximately every 500 ms for 60 seconds, reports maximum active/idle connections and waiting requests, and writes timestamped CSV under `api/test-results/load/`. Its one-minute window may include idle time before/after the 30-second workload. Failed samples are reported and cause a nonzero exit code. Pool gauges are point-in-time values; sub-interval queue spikes can be missed. The application pool maximum is five connections.

Metrics collection is excluded from application request counters. HTTP counters/histograms are cumulative since API startup; compare deltas or restart the isolated API for a fresh run. k6 measures client-observed HTTP duration, while API metrics measure server request handling; these are different boundaries.

Raw reports and CSV are ignored by Git. When retaining reports, use distinct filenames or run identifiers rather than overwriting a known baseline.

## Measurements — 2026-12-14

The first four reports were provided by the user; subsequent fixed-rate runs were executed by the assistant against the same local fixture/API setup. Each workload ran once for 30 seconds. Do not interpret single-run differences as proven improvements.

| Model | Target | HTTP requests | Observed requests/s | Median ms | p95 ms | p99 ms | HTTP errors | Dropped iterations |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Closed | 5 VUs, 1 s pause | 151 | 4.96 | 4.53 | 24.67 | 62.95 | 0% | Not applicable |
| Closed | 20 VUs, 1 s pause | 601 | 19.81 | 3.94 | 11.76 | 50.06 | 0% | Not applicable |
| Closed | 50 VUs, 1 s pause | 1,501 | 49.35 | 4.34 | 18.05 | 76.15 | 0% | Not applicable |
| Arrival | 100 requests/s | 3,002 | 99.79 | 3.83 | 5.23 | 6.71 | 0% | 0 |
| Arrival | 250 requests/s | 7,502 | 249.24 | 3.61 | 6.72 | 25.25 | 0% | 0 |
| Arrival | 500 requests/s | 14,834 | 491.90 | 5.55 | 123.22 | 230.38 | 0% | 168 |
| Arrival, recovery | 250 requests/s | 7,502 | 249.22 | 3.32 | 5.27 | 7.96 | 0% | 0 |

All response checks passed. For the 250 requests/s run, the pool sampler collected 118 successful samples with zero failed samples: maximum active connections 4, maximum idle connections 5, maximum waiting requests 0. No queue was observed in those samples; this does not rule out brief waits.

The 500 requests/s run **failed**, exiting with k6 status 99 because 168 iterations could not start. HTTP error and duration thresholds still passed; passing those criteria does not override the dropped-iteration failure. k6 reported reaching its configured 100-VU ceiling. The pool sampler collected 117 successful samples with no failed samples: maximum active connections 5, maximum waiting requests 88, and 12 samples with a nonzero queue. This is observed pool pressure under this workload, not proof that PostgreSQL alone was the root cause. Application scheduling, logging, the generator, and shared host resources may contribute. The sampling window was started separately and includes only the timestamps present in the CSV, not a guaranteed full-run trace.

The highest fixed rate that passed all criteria in the initial comparison was 250 requests/s. This is a tested reference point for this scenario, not an operating recommendation or a measured maximum capacity. The failure at 500 does not locate the precise boundary. No pool size, VU limit, or threshold was increased to hide the result.

A subsequent 250 requests/s recovery run passed all criteria: 7,502 HTTP requests, zero errors, zero dropped iterations, and p95 5.27 ms. This demonstrates recovery for the tested workload after the 500 requests/s run; it does not establish long-duration stability.

The environment reported Node v24.22.0 on Windows, AMD Ryzen 7 4800HS, 16 logical processors, and approximately 7 GiB of memory visible to the reporting process. The PostgreSQL server and k6 ran through Docker Desktop. Exact Docker VM allocations, background workload, CPU utilization, and disk-cache state were not recorded. Later runs likely benefit from warmed connections/buffers; different arrival patterns also change burstiness.

No application optimization has been attributed to these results. A meaningful bottleneck must be identified before changing query indexes, pooling, or application code. To determine a production capacity limit, use production-like hardware/data, representative endpoint mixes including authenticated writes, sustained/repeated runs, resource monitoring, and an agreed latency/error budget. Stop increasing local load when thresholds fail or the machine becomes resource-constrained.

References: [k6 constant arrival rate](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/) and [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).
