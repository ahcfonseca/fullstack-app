import { createHash } from 'node:crypto';
import type { OrderItem } from './orders.service.js';

export function hashOrderItems(items: OrderItem[]): string {
    const normalizedItems = items
        .map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
        }))
        .sort((a, b) => a.productId - b.productId);

    return createHash('sha256')
        .update(JSON.stringify(normalizedItems))
        .digest('hex');
}
