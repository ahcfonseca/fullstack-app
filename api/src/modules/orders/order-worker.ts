import type { Pool, PoolClient } from 'pg';
import { enqueueOrderEvent } from './order-events.repository.js';
import { listOrderStockItems, restoreProductStock } from './orders.repository.js';

import {
    claimExpiredReservation, claimOutboxEvent, markOrderExpired,
    markOutboxProcessed, recordOrderAuditEvent, recordOutboxFailure, type OutboxEvent,
} from './order-worker.repository.js';
export { recordOrderAuditEvent, retryDeadOutboxEvent } from './order-worker.repository.js';
export type { OutboxEvent } from './order-worker.repository.js';

export async function expireNextReservation(db: Pool): Promise<boolean> {
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const order = await claimExpiredReservation(client);
        if (!order) {
            await client.query('COMMIT');
            return false;
        }
        for (const item of await listOrderStockItems(client, order.id)) {
            await restoreProductStock(client, item.productId, item.quantity);
        }
        await markOrderExpired(client, order.id);
        await enqueueOrderEvent(client, order.id, 'expired');
        await client.query('COMMIT');
        return true;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}

export async function processNextOutboxEvent(
    db: Pool,
    handle: (client: PoolClient, event: OutboxEvent) => Promise<void> = recordOrderAuditEvent,
): Promise<'idle' | 'processed' | 'retry' | 'dead'> {
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const event = await claimOutboxEvent(client);
        if (!event) {
            await client.query('COMMIT');
            return 'idle';
        }
        await client.query('SAVEPOINT task_effects');
        let outcome: 'processed' | 'retry' | 'dead' = 'processed';
        try {
            await handle(client, event);
            await markOutboxProcessed(client, event.id);
        } catch {
            // Roll back task effects, including aborted SQL, before scheduling the retry.
            await client.query('ROLLBACK TO SAVEPOINT task_effects');
            const attempts = event.attempts + 1;
            outcome = attempts >= 5 ? 'dead' : 'retry';
            await recordOutboxFailure(client, event.id, attempts,
                Math.min(300, 2 ** (attempts - 1)), outcome === 'dead');
        }
        await client.query('COMMIT');
        return outcome;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}

export async function runOrderWorkerCycle(db: Pool) {
    let expired = 0;
    for (let count = 0; count < 20; count++) {
        if (!await expireNextReservation(db)) break;
        expired++;
    }
    const outcomes = { processed: 0, retry: 0, dead: 0 };
    for (let count = 0; count < 20; count++) {
        const outcome = await processNextOutboxEvent(db);
        if (outcome === 'idle') break;
        outcomes[outcome]++;
    }
    return { expired, ...outcomes };
}
