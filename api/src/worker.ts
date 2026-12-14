import { setTimeout } from 'node:timers/promises';
import { loadConfig } from './config/env.js';
import { createDatabasePool } from './database/pool.js';
import { retryDeadOutboxEvent, runOrderWorkerCycle } from './modules/orders/order-worker.js';

if (process.env.VERCEL === '1') {
    throw new Error('The order worker requires a persistent process outside Vercel Functions.');
}
const config = loadConfig();
const db = createDatabasePool(config.DATABASE_URL);
const args = process.argv.slice(2);
let stopping = false;
const stop = () => { stopping = true; };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

try {
    if (args.length === 2 && args[0] === '--retry') {
        const retried = await retryDeadOutboxEvent(db, args[1]);
        console.log(retried ? 'Outbox event scheduled for retry.' : 'No failed event available for retry.');
    } else {
        if (args.length > 1 || (args.length === 1 && args[0] !== '--once')) {
            throw new Error('Usage: worker [--once | --retry EVENT_ID]');
        }
        do {
            try {
                const result = await runOrderWorkerCycle(db);
                if (Object.values(result).some((value) => value > 0) || args[0] === '--once') {
                    console.log(JSON.stringify({ event: 'order_worker_cycle', ...result }));
                }
            } catch {
                console.error(JSON.stringify({ event: 'order_worker_cycle_failed' }));
                if (args[0] === '--once') {
                    process.exitCode = 1;
                    break;
                }
            }
            if (args[0] === '--once' || stopping) break;
            await setTimeout(1000);
        } while (!stopping);
    }
} finally { await db.end(); }
