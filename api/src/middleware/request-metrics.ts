import type { RequestHandler } from 'express';
import type { createMetrics } from '../observability/metrics.js';

type Metrics = ReturnType<typeof createMetrics>;

export function createRequestMetrics(metrics: Metrics): RequestHandler {
    return (request, response, next) => {
        const startedAt = performance.now();

        response.once('finish', () => {
            const route = request.route?.path ?? 'unmatched';

            if (route === '/metrics') return;

            const labels = {
                method: request.method,
                route,
                status: String(response.statusCode),
            };

            metrics.httpRequestsTotal.inc(labels);
            metrics.httpRequestDurationSeconds.observe(
                labels,
                (performance.now() - startedAt) / 1000,
            );
        });

        next();
    };
}
