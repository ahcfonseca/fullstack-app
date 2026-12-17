# Local observability and alert rules

The Compose `observability` profile provides Prometheus, Alertmanager, Grafana, Tempo, and the OpenTelemetry Collector. Prometheus scrapes the development API at `host.docker.internal:3001/metrics` every 15 seconds. These alerts monitor that local target, not the published Vercel application. Production does not expose this metrics endpoint.

## Local distributed tracing

Start the trace backend and Grafana from the repository root:

```powershell
docker compose --profile observability up -d otel-collector grafana
```

In `web/.env.local`, enable tracing without changing the existing API URL or internal key:

```dotenv
OTEL_ENABLED=1
```

Run the API and frontend in separate terminals:

```powershell
# From api/
npm.cmd run dev:trace
```

```powershell
# From web/
npm.cmd run dev
```

Restart the frontend after changing its environment file. The API tracing entry point initializes instrumentation before loading the server. Next.js starts its SDK through `web/instrumentation.ts`; a process-global reference prevents duplicate SDK initialization during development reloads.

The services export to the local Collector at `http://127.0.0.1:4318/v1/traces`, which forwards traces to Tempo. The service names are `techstore-web` and `techstore-api`. Server-side API requests use `createApiHeaders()` to inject the active context's `traceparent` header. This connects API spans to the frontend trace; database instrumentation adds PostgreSQL spans under the API operations. The helper forwards only `traceparent`, not baggage or tracestate.

The frontend SDK and header injection require development mode, `OTEL_ENABLED=1`, and a non-Vercel process. The API tracing entry point rejects production and Vercel execution. This setup validates local tracing and does not configure production telemetry.

### Verify a complete trace

1. Open the storefront at http://localhost:3000 and reload the home page.
2. Wait several seconds for export, then open http://localhost:3003/explore and select the **Tempo** data source.
3. Search with TraceQL:

   ```traceql
   { resource.service.name = "techstore-web" && span.http.route = "/" }
   ```

4. Open a recent trace and confirm both service names appear. Expand the span tree to inspect API routes such as `/products` and their `db.query` children.

The query selects traces containing a matching frontend span; it does not restrict the opened trace to that service. Static resource requests may produce single-span frontend traces, so select the home route. If API spans are missing, confirm the API uses `dev:trace`, the frontend points to that local API, both services export to the same Collector, and both SDKs have had time to export. Refresh an already-open trace after export.

The privacy exporters retain trace/parent identifiers while filtering attributes, events, resource information, and operation names. Unrecognized Next.js operations appear as `application.operation`; Express internals appear as `express.operation`. Raw SQL, authentication headers, cookies, and full request URLs are not exported by these filters. Span durations can overlap and include child operations, so their sum is not the page duration. Development timings include framework overhead and are not production performance measurements.

### Validation recorded — 2026-12-15

The home trace contained **63 spans across two services**: 15 frontend spans and 48 API spans, including `/products`, `/me`, `/cart`, and database operations. Inspection of the Tempo response confirmed API parent identifiers linked to frontend spans; the Grafana UI also showed both services. The observed trace duration was 727.6 ms. This was a local manual integration check, not an automated regression test or latency objective. The frontend TypeScript check passed after adding context propagation.

### Local sampling

Set this variable in both `api/.env` and `web/.env.local`, then restart both development processes:

```dotenv
OTEL_TRACES_SAMPLER=parentbased_always_on
```

This samples every new root trace and respects an existing parent's sampling decision. A request with an unsampled parent therefore remains unsampled. It does not independently sample each span or force every incoming trace to be recorded. Production tracing remains disabled by the existing entry-point guards.

On 2026-12-16, after restarting with this setting, the user confirmed a home trace containing frontend operations, the API `/products` operation, and a database span in Grafana. This verifies continued local propagation/export after the configuration change; suppression for an unsampled parent has not been separately exercised.

### Correlate logs with traces

The API writes JSON logs to its terminal. Reload the home page and locate a `request_completed` log for `/products`. Copy its `traceId` and search by **Trace ID** in Tempo to open the related frontend/API/database trace.

`requestId` identifies one API request and uses a UUID format with hyphens. `traceId` identifies the distributed trace and contains 32 hexadecimal characters without hyphens. Removing hyphens from a request ID does not produce a trace ID. A log only includes `traceId` when a valid span context is active.

On 2026-12-16, the user successfully opened a trace using the ID from an API log. The existing API tracing integration test also passed: it checks that the completed-request log, HTTP span, and PostgreSQL span share the same trace ID, while preserving the request ID and filtering sensitive trace data.

## Alerts

| Alert | Condition | Persistence | Severity |
| --- | --- | --- | --- |
| `ApiUnavailable` | Prometheus reports `up == 0` for the API target | 2 minutes | critical |
| `ApiHighErrorRate` | More than 5% of HTTP responses are 5xx, with at least 100 requests in the trailing 5 minutes | 2 minutes | warning |
| `ApiHighLatency` | Estimated HTTP p95 exceeds 500 ms, with at least 100 requests in the trailing 5 minutes | 2 minutes | warning |

Rules are evaluated every 15 seconds. `Inactive` means the condition is not currently satisfied; `Pending` means it is satisfied but the persistence period has not elapsed; `Firing` means it has persisted long enough. A healthy low-traffic API can have inactive error/latency alerts because of the minimum-volume guard.

These thresholds are initial local exercise settings, not agreed production SLOs. Error and latency expressions aggregate by job, service, and environment across methods/routes/statuses. The histogram p95 is an estimate based on cumulative buckets and differs from k6's client-side measurements. Rates account for counter resets. The unavailable alert indicates a failed metrics scrape (including connectivity, timeout, or authentication failure), not necessarily a process crash. It does not detect a target removed from configuration or directly establish database readiness.

## Load and inspect

From the repository root:

```powershell
docker compose --profile observability up -d prometheus
```

The Compose service mounts the Prometheus configuration and `alerts.yml` read-only. After changing rule contents, validate first and restart Prometheus:

```powershell
docker compose --profile observability restart prometheus
```

Inspect rules at http://localhost:9090/alerts and scrape health at http://localhost:9090/targets. With the local API running and no sustained error/latency condition, all three rules should be inactive. Successful collection is separate from whether an alert condition is true.

## Tests without stopping the API

From the repository root in PowerShell:

```powershell
docker run --rm --entrypoint /bin/promtool --mount "type=bind,source=${PWD}\observability\prometheus,target=/etc/prometheus,readonly" prom/prometheus:v3.5.0 check config /etc/prometheus/prometheus.yml

docker run --rm --entrypoint /bin/promtool --mount "type=bind,source=${PWD}\observability\prometheus,target=/etc/prometheus,readonly" --workdir /etc/prometheus prom/prometheus:v3.5.0 test rules /etc/prometheus/alerts.test.yml
```

`alerts.test.yml` supplies synthetic time series. Nine scenarios cover healthy traffic, brief scrape failure, sustained failure/recovery, low-volume suppression for errors/latency, and sustained error/latency recovery. These are configuration/rule unit tests, not API integration tests. `SUCCESS` means the simulated expected alerts match; it does not prove collection or delivery in a running system.

The `Prometheus alert checks` GitHub Actions job runs configuration validation and rule tests using the same pinned `prom/prometheus:v3.5.0` image. It needs neither a live API nor PostgreSQL.

## Local Alertmanager

Prometheus forwards firing alerts to `alertmanager:9093` over the Compose network. The Alertmanager UI is bound to loopback at http://localhost:9093. Start it and reload Prometheus after changing the forwarding configuration:

```powershell
docker compose --profile observability up -d alertmanager prometheus
docker compose --profile observability restart prometheus
```

The `local-only` route groups by alert name, job, service, and environment. It waits 30 seconds initially, uses a 5-minute group interval and a 4-hour repeat interval. Its receiver deliberately has no notification integration: alerts can be received and inspected locally, but **no email, chat message, or external incident notification is sent**. Local silence/notification state persists in `alertmanager-data`; avoid deleting volumes during routine restarts. This is a single local instance, not an HA deployment.

Validate configuration with the pinned image:

```powershell
docker run --rm --entrypoint /bin/amtool --mount "type=bind,source=${PWD}\observability\alertmanager,target=/etc/alertmanager,readonly" prom/alertmanager:v0.35.1 check-config /etc/alertmanager/alertmanager.yml
```

The same validation runs in the observability CI job. An empty Alertmanager UI is expected when no alerts are firing. Successful configuration validation alone does not prove end-to-end alert delivery; the local unavailability drill below separately verified that path.

External notification delivery and production monitoring are outside the currently agreed scope. Agreed service objectives and live error/latency incident drills have not been completed. Firing/recovery for all three rules are covered by synthetic-series tests.

## Local incident drill — 2026-12-15

The user stopped only the development API on port 3001 while keeping Docker and the monitoring services running. Prometheus changed `ApiUnavailable` to firing, and Alertmanager received it with the expected job, instance, service, environment, and critical severity. The API was then restarted; the user confirmed all three Prometheus rules inactive and no active alert in Alertmanager.

This validates local scrape-failure detection, the persistence condition, forwarding to Alertmanager, and resolution after recovery. No external notification receiver or production deployment was involved. Exact detection and recovery durations were not measured, so this exercise establishes no response-time objective.

## Local database incident — 2026-12-17

The user stopped Docker locally and reloaded the storefront. The products section displayed `Products are temporarily unavailable. Please try again later.` while the remaining homepage content stayed available. After restarting Docker and reloading, products were displayed again.

Using the failed request's API log `traceId`, the user opened the matching trace in Tempo. Error status was visible on PostgreSQL `db.query` spans, an Express operation, and `HTTP GET /products`, connected to frontend operations. This validates localized catalog fallback, error log/trace correlation, and recovery after restoring the local dependency. Stopping Docker may also stop the observability containers; this was not an uninterrupted monitoring or alert-delivery drill. No alert firing, exact recovery time, or production behavior was established by this check.

## Remaining scope

- Business spans for checkout/simulated payment and dedicated checkout outcome metrics remain to be implemented. Existing HTTP/database spans and checkout logs are already available.
- Additional dashboards were deferred. Agreed availability/latency objectives, a live simulator latency drill, and a separate unsampled-parent suppression check have not been completed.
- Production monitoring, external alert notifications, and production recovery drills remain outside the completed local validation. See [DEPLOYMENT.md](../DEPLOYMENT.md) for deployment and recovery limits.
