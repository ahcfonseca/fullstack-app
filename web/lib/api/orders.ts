import 'server-only';

import {
    checkoutConflictSchema,
    checkoutResponseSchema,
    type CheckoutInput,
} from '@/features/checkout/checkout.schema';
import { orderDetailsSchema, ordersResponseSchema } from '@/features/orders/order.schema';
import { createApiHeaders } from './headers';

export async function cancelCustomerOrder(token: string, orderId: number) {
    const apiUrl = process.env.API_URL;
    if (!apiUrl) throw new Error('API_URL is missing.');
    const response = await fetch(new URL(`/orders/${orderId}/cancel`, apiUrl), {
        method: 'POST',
        headers: createApiHeaders({ Authorization: `Bearer ${token}` }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) return 'unauthenticated' as const;
    if (response.status === 404) return 'not-found' as const;
    if (response.status === 409) return 'conflict' as const;
    if (response.status !== 204) throw new Error('Unable to cancel the order.');
    return 'cancelled' as const;
}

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

export async function getCustomerOrders(
    token: string,
    limit = 20,
    offset = 0,
) {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const url = new URL('/orders', apiUrl);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', String(offset));

    const response = await fetch(url, {
        headers: createApiHeaders({
            Authorization: `Bearer ${token}`,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (response.status === 401) {
        return { status: 'unauthenticated' } as const;
    }

    if (!response.ok) {
        throw new Error('Unable to load orders.');
    }

    const data: unknown = await response.json();
    const { items, hasMore } = ordersResponseSchema.parse(data);

    return { status: 'success', items, hasMore } as const;
}

export async function getCustomerOrder(
    token: string,
    orderId: number,
) {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const response = await fetch(
        new URL(`/orders/${orderId}`, apiUrl),
        {
            headers: createApiHeaders({
                Authorization: `Bearer ${token}`,
            }),
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
        },
    );

    if (response.status === 401) {
        return { status: 'unauthenticated' } as const;
    }

    if (response.status === 404) {
        return { status: 'not-found' } as const;
    }

    if (!response.ok) {
        throw new Error('Unable to load the order.');
    }

    const data: unknown = await response.json();
    const order = orderDetailsSchema.parse(data);

    return { status: 'success', order } as const;
}
