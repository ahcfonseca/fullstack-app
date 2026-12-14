'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { cancelCustomerOrder } from '@/lib/api/orders';

export type CancelOrderState = { error?: string };

export async function cancelOrderAction(
    _previousState: CancelOrderState,
    formData: FormData,
): Promise<CancelOrderState> {
    const parsed = z.coerce.number().int().min(1).max(2147483647)
        .safeParse(formData.get('orderId'));
    if (!parsed.success) return { error: 'Invalid order ID.' };
    const token = (await cookies()).get('session')?.value;
    if (!token) redirect('/login');

    let result;
    try {
        result = await cancelCustomerOrder(token, parsed.data);
    } catch {
        return { error: 'Unable to cancel the order. Please try again.' };
    }
    if (result === 'unauthenticated') redirect('/login');
    if (result === 'not-found') return { error: 'Order not found.' };
    if (result === 'conflict') {
        revalidatePath(`/orders/${parsed.data}`);
        return { error: 'This order can no longer be cancelled. Refresh its details to see its current status.' };
    }
    revalidatePath(`/orders/${parsed.data}`);
    revalidatePath('/orders');
    revalidatePath('/');
    return {};
}
