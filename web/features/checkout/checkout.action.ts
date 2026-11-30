'use server';

import { submitOrder } from '@/lib/api/orders';
import { cookies } from 'next/headers';
import {
    checkoutSchema,
    idempotencyKeySchema,
    type CheckoutResult,
} from './checkout.schema';

export type CheckoutState = {
    status: 'idle' | 'error' | 'created' | 'uncertain' | 'conflict';
    error?: string;
    order?: CheckoutResult;
};

export async function checkoutAction(
    _previousState: CheckoutState,
    formData: FormData,
): Promise<CheckoutState> {
    const itemsText = formData.get('items');

    if (typeof itemsText !== 'string') {
        return {
            status: 'error',
            error: 'Invalid checkout data.',
        };
    }

    let items: unknown;

    try {
        items = JSON.parse(itemsText);
    } catch {
        return {
            status: 'error',
            error: 'Invalid checkout data.',
        };
    }

    const parsed = checkoutSchema.safeParse({ items });

    if (!parsed.success) {
        return {
            status: 'error',
            error: 'Your bag must contain 1 to 20 distinct products with valid quantities.',
        };
    }

    const parsedKey = idempotencyKeySchema.safeParse(
        formData.get('idempotencyKey'),
    );

    if (!parsedKey.success) {
        return {
            status: 'error',
            error: 'Invalid checkout key. Please try again.',
        };
    }

    const cookieStore = await cookies();
    const token = cookieStore.get('session')?.value;

    if (!token) {
        return {
            status: 'error',
            error: 'Sign in before placing your order.',
        };
    }

    try {
        const result = await submitOrder(
            parsed.data,
            token,
            parsedKey.data,
        );

        if (result.status === 'unauthenticated') {
            cookieStore.delete('session');

            return {
                status: 'error',
                error: 'Your session has expired. Please sign in again.',
            };
        }

        if (result.status === 'unavailable') {
            return {
                status: 'error',
                error: 'Some products are unavailable or have insufficient stock. Review your bag.',
            };
        }

        if (result.status === 'idempotency-conflict') {
            return {
                status: 'conflict',
                error: 'This checkout key was already used for a different order. Check your previous order before trying again.',
            };
        }

        return {
            status: 'created',
            order: result.order,
        };
    } catch {
        return {
            status: 'uncertain',
            error: 'We could not confirm your order. Use "Retry same order" to retry without creating a duplicate.',
        };
    }
}
