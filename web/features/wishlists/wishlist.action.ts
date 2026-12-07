'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { accountRequest } from '@/lib/api/account';
import type { ActionState } from '@/features/account/action-state';
const inputSchema = z.discriminatedUnion('operation', [
    z.object({ operation: z.literal('create'), name: z.string().trim().min(1).max(80) }),
    z.object({ operation: z.literal('delete'), id: z.coerce.number().int().positive() }),
    z.object({ operation: z.literal('add'), id: z.coerce.number().int().positive(), productId: z.coerce.number().int().positive() }),
    z.object({ operation: z.literal('remove'), id: z.coerce.number().int().positive(), productId: z.coerce.number().int().positive() }),
]);
export async function wishlistAction(_state: ActionState, form: FormData): Promise<ActionState> {
    const parsed = inputSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: 'Enter valid wishlist data.' };
    const input = parsed.data;
    const path = input.operation === 'create' ? '/wishlists'
        : `/wishlists/${input.id}${'productId' in input ? `/items/${input.productId}` : ''}`;
    let response: Response;
    try {
        response = await accountRequest(path, {
            method: input.operation === 'create' ? 'POST' : input.operation === 'add' ? 'PUT' : 'DELETE',
            body: input.operation === 'create' ? JSON.stringify({ name: input.name }) : undefined,
        });
    } catch { return { error: 'Unable to update your wishlist. Please sign in and try again.' }; }
    if (!response.ok) return { error: response.status === 404 ? 'Wishlist or product unavailable.' : 'Unable to update your wishlist.' };
    revalidatePath('/wishlists', 'layout');
    return { success: 'Wishlist updated.' };
}
