import { startTracing } from './observability/tracing.js';
import { writeLog } from './observability/logger.js';

if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error('The tracing development server cannot run in production.');
}

process.env.OTEL_ENABLED = '1';
const sdk = startTracing();

process.once('beforeExit', async () => {
    try {
        await sdk?.shutdown();
    } catch {
        writeLog('error', 'tracing_shutdown_failed');
    }
});

try {
    await import('./server.js');
} catch (error) {
    await sdk?.shutdown();
    throw error;
}
