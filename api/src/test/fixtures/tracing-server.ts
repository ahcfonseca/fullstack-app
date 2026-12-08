import { startTracing } from '../../observability/tracing.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/b2b_test' || process.env.NODE_ENV !== 'test') {
    throw new Error('Tracing integration tests must use b2b_test.');
}

const sdk = startTracing();
const { buildApp } = await import('../../app.js');
const { app, close } = buildApp(databaseUrl);
const server = app.listen(0, '127.0.0.1', () => {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server has no TCP port.');
    process.send?.({ port: address.port });
});

process.once('message', async () => {
    try {
        await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        await close();
        await sdk?.shutdown();
    } finally {
        process.disconnect?.();
    }
});
