import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { SafeTraceExporter } from './trace-exporter.js';
import { resourceFromAttributes } from '@opentelemetry/resources';

export function startTracing() {
    if (process.env.OTEL_ENABLED !== '1') {
        return;
    }

    const sdk = new NodeSDK({
        serviceName: 'techstore-api',
        autoDetectResources: false,
        resource: resourceFromAttributes({
            'deployment.environment.name': process.env.NODE_ENV ?? 'development',
        }),
        traceExporter: new SafeTraceExporter(new OTLPTraceExporter({
            url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT
                ?? 'http://127.0.0.1:4318/v1/traces',
            timeoutMillis: 5000,
        })),
        metricReaders: [],
        logRecordProcessors: [],
        instrumentations: [
            new HttpInstrumentation({
                ignoreIncomingRequestHook: (request) => request.url?.split('?')[0] === '/metrics',
            }),
            new ExpressInstrumentation(),
            new PgInstrumentation({
                enhancedDatabaseReporting: false,
                requireParentSpan: true,
            }),
        ],
    });

    sdk.start();

    return sdk;
}
