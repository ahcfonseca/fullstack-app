import 'server-only';
import { context, propagation } from '@opentelemetry/api';

export function createApiHeaders(
    initialHeaders?: HeadersInit,
): Headers {
    const headers = new Headers(initialHeaders);
    const internalApiKey = process.env.API_INTERNAL_KEY;

    if (internalApiKey) {
        headers.set('X-Internal-Api-Key', internalApiKey);
    }

    if (
        process.env.NODE_ENV === 'development' &&
        process.env.OTEL_ENABLED === '1' &&
        process.env.VERCEL !== '1'
    ) {
        propagation.inject(context.active(), headers, {
            set(carrier, key, value) {
                if (key === 'traceparent') {
                    carrier.set(key, value);
                }
            },
        });
    }

    return headers;
}
