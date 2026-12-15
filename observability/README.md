# Local observability and alert rules

The Compose `observability` profile provides Prometheus, Alertmanager, Grafana, Tempo, and the OpenTelemetry Collector. Prometheus scrapes the development API at `host.docker.internal:3001/metrics` every 15 seconds. These alerts monitor that local target, not the published Vercel application. Production does not expose this metrics endpoint.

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
