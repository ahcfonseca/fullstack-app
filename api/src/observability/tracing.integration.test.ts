import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

type WireSpan = {
    name: string;
    traceId: string;
    parentSpanId?: string;
    attributes: { key: string; value: { stringValue?: string } }[];
};
type TraceBatch = {
    resourceSpans: {
        resource: { attributes: { key: string; value: { stringValue?: string } }[] };
        scopeSpans: { spans: WireSpan[] }[];
    }[];
};

test('exports sanitized HTTP and database spans through OTLP after early ESM initialization', { timeout: 30000 }, async (t) => {
    const batches: TraceBatch[] = [];
    const bodies: string[] = [];
    const collector = createServer(async (request, response) => {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk));
        const body = Buffer.concat(chunks).toString('utf8');
        bodies.push(body);
        try {
            assert.equal(request.url, '/v1/traces');
            batches.push(JSON.parse(body));
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end('{}');
        } catch {
            response.writeHead(400); response.end();
        }
    });
    t.after(() => new Promise<void>((resolve) => {
        collector.closeAllConnections();
        collector.close(() => resolve());
    }));
    collector.listen(0, '127.0.0.1');
    await once(collector, 'listening');
    const collectorAddress = collector.address();
    assert.ok(collectorAddress && typeof collectorAddress !== 'string');

    const apiDirectory = fileURLToPath(new URL('../../', import.meta.url));
    const child = fork(fileURLToPath(new URL('../test/fixtures/tracing-server.ts', import.meta.url)), [], {
        cwd: apiDirectory,
        execArgv: ['--import=./src/observability/register-loader.mjs', '--import=tsx'],
        env: {
            ...process.env,
            NODE_ENV: 'test',
            OTEL_ENABLED: '1',
            OTEL_SDK_DISABLED: 'false',
            OTEL_TRACES_SAMPLER: 'always_on',
            OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: `http://127.0.0.1:${collectorAddress.port}/v1/traces`,
        },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let diagnostic = '';
    let output = '';
    child.stderr?.on('data', (chunk) => { diagnostic += String(chunk); });
    child.stdout?.on('data', (chunk) => { output += String(chunk); });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    const stopped = once(child, 'exit');
    const ready = await Promise.race([
        once(child, 'message').then(([message]) => message as { port: number }),
        stopped.then(() => { throw new Error(`Tracing test server exited before startup: ${diagnostic}`); }),
    ]);
    const traceId = '1'.repeat(32);
    const parentSpanId = '2'.repeat(16);
    const response = await fetch(`http://127.0.0.1:${ready.port}/products?q=private-tracing-query`, {
        headers: {
            traceparent: `00-${traceId}-${parentSpanId}-01`,
            Authorization: 'Bearer private-tracing-token',
            Cookie: 'session=private-tracing-session',
        },
        signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    child.send('shutdown');
    const [exitCode] = await stopped;
    assert.equal(exitCode, 0, diagnostic);

    const resources = batches.flatMap((batch) => batch.resourceSpans);
    const spans = resources.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans));
    const httpSpan = spans.find((span) => span.name === 'HTTP GET /products');
    const databaseSpan = spans.find((span) => span.attributes.some((attribute) =>
        (attribute.key === 'db.system' || attribute.key === 'db.system.name') && attribute.value.stringValue === 'postgresql',
    ));
    assert.ok(httpSpan, `HTTP server instrumentation must export a span. ${diagnostic}`);
    assert.ok(databaseSpan, 'PostgreSQL instrumentation must export a query span.');
    assert.equal(httpSpan.traceId, traceId);
    assert.equal(httpSpan.parentSpanId, parentSpanId);
    assert.equal(databaseSpan.traceId, httpSpan.traceId);
    const logs = output.split('\n').flatMap((line) => {
        try { return [JSON.parse(line)]; } catch { return []; }
    });
    const completed = logs.find((entry) => entry.event === 'request_completed' && entry.route === '/products');
    assert.ok(completed, 'The API must log the completed products request.');
    assert.equal(completed.traceId, httpSpan.traceId);
    assert.equal(typeof completed.requestId, 'string');
    assert.ok(resources.some((resource) => resource.resource.attributes.some((attribute) => attribute.key === 'service.name' && attribute.value.stringValue === 'techstore-api')));
    assert.ok(!bodies.join('').includes('private-tracing'));
    assert.ok(!bodies.join('').includes('db.statement'));
});
