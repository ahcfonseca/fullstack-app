import type { Pool } from 'pg';
import { Counter, Gauge, Histogram, Registry } from 'prom-client';

export function createMetrics(db: Pool) {
    const registry = new Registry();

    const httpRequestsTotal = new Counter({
        name: 'http_requests_total',
        help: 'Total number of completed HTTP requests.',
        labelNames: ['method', 'route', 'status'] as const,
        registers: [registry],
    });

    const httpRequestDurationSeconds = new Histogram({
        name: 'http_request_duration_seconds',
        help: 'Duration of completed HTTP requests in seconds.',
        labelNames: ['method', 'route', 'status'] as const,
        buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
        registers: [registry],
    });

    new Gauge({
        name: 'database_pool_connections',
        help: 'Current database pool connections by state.',
        labelNames: ['state'] as const,
        registers: [registry],
        collect() {
            this.set({ state: 'idle' }, db.idleCount);
            this.set(
                { state: 'active' },
                db.totalCount - db.idleCount,
            );
        },
    });

    new Gauge({
        name: 'database_pool_waiting_requests',
        help: 'Requests waiting for a database pool connection.',
        registers: [registry],
        collect() {
            this.set(db.waitingCount);
        },
    });

    return {
        registry,
        httpRequestsTotal,
        httpRequestDurationSeconds,
    };
}
