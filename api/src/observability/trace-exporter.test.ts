import assert from 'node:assert/strict';
import test from 'node:test';
import { context, SpanStatusCode, trace, createTraceState } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider, type SpanExporter } from '@opentelemetry/sdk-trace';
import { SafeTraceExporter } from './trace-exporter.js';

test('filters exported spans without changing original spans or their timings', async (t) => {
    const original = new InMemorySpanExporter();
    const destination = new InMemorySpanExporter();
    const provider = new TracerProvider({
        resource: resourceFromAttributes({
            'service.name': 'techstore-api',
            'deployment.environment.name': 'test',
            'user.email': 'private@example.com',
        }),
        spanProcessors: [
            new SimpleSpanProcessor({ exporter: original }),
            new SimpleSpanProcessor({ exporter: new SafeTraceExporter(destination) }),
        ],
    });
    t.after(() => provider.shutdown());
    const span = provider.getTracer('private-scope', 'private-version').startSpan('GET /products?token=private-token', {
        attributes: {
            'http.request.method': 'GET', 'http.route': '/products',
            'http.response.status_code': 500,
            'url.full': 'http://example.com/products?token=private-token',
            'db.statement': 'SELECT private_password FROM users',
            'http.request.header.authorization': 'Bearer private-token',
        },
        links: [{ context: { traceId: '1'.repeat(32), spanId: '2'.repeat(16), traceFlags: 1, traceState: createTraceState('vendor=private-state') }, attributes: { 'user.email': 'private@example.com' } }],
    });
    span.setStatus({ code: SpanStatusCode.ERROR, message: 'private database error' });
    span.recordException(new Error('private exception'));
    span.end();
    await provider.forceFlush();

    const raw = original.getFinishedSpans()[0];
    const filtered = destination.getFinishedSpans()[0];
    assert.ok(filtered);
    assert.equal(filtered.name, 'HTTP GET /products');
    assert.deepEqual(filtered.attributes, { 'http.request.method': 'GET', 'http.route': '/products', 'http.response.status_code': 500 });
    assert.deepEqual(filtered.status, { code: SpanStatusCode.ERROR });
    assert.deepEqual(filtered.events, []);
    assert.deepEqual(filtered.resource.attributes, { 'service.name': 'techstore-api', 'deployment.environment.name': 'test' });
    assert.deepEqual(filtered.instrumentationScope, { name: 'application' });
    assert.deepEqual(filtered.startTime, raw.startTime);
    assert.deepEqual(filtered.endTime, raw.endTime);
    assert.deepEqual(filtered.duration, raw.duration);
    assert.deepEqual(filtered.spanContext(), { traceId: raw.spanContext().traceId, spanId: raw.spanContext().spanId, traceFlags: raw.spanContext().traceFlags });
    assert.equal(filtered.links[0].context.traceState, undefined);
    assert.equal(filtered.links[0].attributes, undefined);
    assert.ok(!JSON.stringify(filtered).includes('private'));
    assert.ok(raw.name.includes('private-token'));
    assert.equal(raw.events.length, 1);
    assert.equal(raw.status.message, 'private database error');
});

test('preserves parent and child trace correlation through the safe exporter', async (t) => {
    const destination = new InMemorySpanExporter();
    const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter: new SafeTraceExporter(destination) })] });
    t.after(() => provider.shutdown());
    const tracer = provider.getTracer('techstore-api');
    const parent = tracer.startSpan('order.checkout');
    const child = tracer.startSpan('SELECT private_customer', {
        attributes: { 'db.system.name': 'postgresql', 'db.operation.name': 'SELECT' },
    }, trace.setSpan(context.active(), parent));
    child.end(); parent.end();
    await provider.forceFlush();
    const spans = destination.getFinishedSpans();
    const exportedParent = spans.find((span) => span.name === 'order.checkout');
    const exportedChild = spans.find((span) => span.name === 'db SELECT');
    assert.ok(exportedParent); assert.ok(exportedChild);
    assert.equal(exportedChild.spanContext().traceId, exportedParent.spanContext().traceId);
    assert.equal(exportedChild.parentSpanContext?.spanId, exportedParent.spanContext().spanId);
});

test('forwards export failures to the SDK callback', () => {
    const failure = { code: 1, error: new Error('Exporter unavailable') };
    const delegate: SpanExporter = {
        export(_spans, callback) { callback(failure); },
        async shutdown() {},
    };
    let received: unknown;
    new SafeTraceExporter(delegate).export([], (result) => { received = result; });
    assert.equal(received, failure);
});

test('forwards flush and shutdown to the underlying exporter', async () => {
    const operations: string[] = [];
    const delegate: SpanExporter = {
        export(_spans, callback) { callback({ code: 0 }); },
        async forceFlush() { operations.push('flush'); },
        async shutdown() { operations.push('shutdown'); },
    };
    const exporter = new SafeTraceExporter(delegate);
    await exporter.forceFlush(); await exporter.shutdown();
    assert.deepEqual(operations, ['flush', 'shutdown']);
    await new SafeTraceExporter({ export: delegate.export, shutdown: delegate.shutdown }).forceFlush();
});
