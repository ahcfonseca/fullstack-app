import type { SpanContext } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';
import { sanitizeTraceAttributes } from './trace-attributes.js';

type ExportCallback = Parameters<SpanExporter['export']>[1];

const scopeNames = new Set([
    '@opentelemetry/instrumentation-http',
    '@opentelemetry/instrumentation-express',
    '@opentelemetry/instrumentation-pg',
    'techstore-api',
    'techstore-web',
]);

function copyContext(context: SpanContext): SpanContext {
    return {
        traceId: context.traceId,
        spanId: context.spanId,
        traceFlags: context.traceFlags,
    };
}

function sanitizeSpan(span: ReadableSpan): ReadableSpan {
    const attributes = sanitizeTraceAttributes(span.attributes);
    const method = attributes['http.request.method'] ?? attributes['http.method'];
    const route = attributes['http.route'];
    const operation = attributes['db.operation.name'] ?? attributes['db.operation'];
    const service = span.resource.attributes['service.name'];
    const environment = span.resource.attributes['deployment.environment.name'];
    const spanContext = copyContext(span.spanContext());

    let name = 'application.operation';
    if (method) {
        name = route ? `HTTP ${method} ${route}` : `HTTP ${method}`;
    } else if (operation) {
        name = `db ${operation}`;
    } else if (span.instrumentationScope.name === '@opentelemetry/instrumentation-pg') {
        name = 'db.query';
    } else if (span.instrumentationScope.name === '@opentelemetry/instrumentation-express') {
        name = 'express.operation';
    } else if (span.name === 'order.checkout' || span.name === 'payment.simulate') {
        name = span.name;
    }

    return {
        name,
        kind: span.kind,
        spanContext: () => ({ ...spanContext }),
        parentSpanContext: span.parentSpanContext ? copyContext(span.parentSpanContext) : undefined,
        startTime: [...span.startTime],
        endTime: [...span.endTime],
        duration: [...span.duration],
        ended: span.ended,
        attributes,
        status: { code: span.status.code },
        events: [],
        links: span.links.map((link) => ({ context: copyContext(link.context) })),
        resource: resourceFromAttributes({
            'service.name': service === 'techstore-api' || service === 'techstore-web' ? service : 'unknown_service',
            ...(environment === 'development' || environment === 'test' || environment === 'production'
                ? { 'deployment.environment.name': environment } : {}),
        }),
        instrumentationScope: {
            name: scopeNames.has(span.instrumentationScope.name) ? span.instrumentationScope.name : 'application',
        },
        droppedAttributesCount: span.droppedAttributesCount + Object.keys(span.attributes).length - Object.keys(attributes).length,
        droppedEventsCount: span.droppedEventsCount + span.events.length,
        droppedLinksCount: span.droppedLinksCount,
    };
}

export class SafeTraceExporter implements SpanExporter {
    constructor(private readonly delegate: SpanExporter) {}

    export(spans: ReadableSpan[], callback: ExportCallback): void {
        this.delegate.export(spans.map(sanitizeSpan), callback);
    }

    shutdown(): Promise<void> {
        return this.delegate.shutdown();
    }

    forceFlush(): Promise<void> {
        return this.delegate.forceFlush?.() ?? Promise.resolve();
    }
}
