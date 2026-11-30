import 'server-only';

import {
    checkoutConflictSchema,
    checkoutResponseSchema,
    type CheckoutInput,
} from '@/features/checkout/checkout.schema';
import { createApiHeaders } from './headers';

export async function submitOrder(
    input: CheckoutInput,
    token: string,
    idempotencyKey: string,
) {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const response = await fetch(new URL('/orders', apiUrl), {
        method: 'POST',
        headers: createApiHeaders({
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'Idempotency-Key': idempotencyKey,
        }),
        body: JSON.stringify(input),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (response.status === 401) {
        return { status: 'unauthenticated' } as const;
    }

    if (response.status === 409) {
        const data: unknown = await response.json();
        const conflict = checkoutConflictSchema.parse(data);

        if (conflict.code === 'STOCK_UNAVAILABLE') {
            return { status: 'unavailable' } as const;
        }

        return { status: 'idempotency-conflict' } as const;
    }

    if (!response.ok) {
        throw new Error('Unable to create the order.');
    }

    const data: unknown = await response.json();
    const order = checkoutResponseSchema.parse(data);

    return { status: 'created', order } as const;
}
