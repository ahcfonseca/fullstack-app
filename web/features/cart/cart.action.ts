'use server';
import { getCurrentUser } from '@/lib/api/user';
import { accountRequest } from '@/lib/api/account';
import { saveCartSchema } from './cart.schema';
export async function persistCartAction(input: unknown, expectedUserId: number) {
    const parsed = saveCartSchema.safeParse(input);
    if (!parsed.success) return { success: false };
    try {
        const user = await getCurrentUser();
        if (!user || user.id !== expectedUserId) return { success: false };
        const response = await accountRequest('/cart', { method: 'PUT', body: JSON.stringify({ items: parsed.data }) });
        return { success: response.ok };
    } catch { return { success: false }; }
}
