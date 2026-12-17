'use server';
import { revalidatePath } from 'next/cache';
import { accountRequest, requireAccount } from '@/lib/api/account';
import { productInputSchema } from './products.schema';
import type { ActionState } from '@/features/account/action-state';
export async function saveProductAction(_state: ActionState, form: FormData): Promise<ActionState> {
    await requireAccount(true);
    const idText = form.get('id');
    const id = idText ? Number(idText) : undefined;
    if (id !== undefined && (!Number.isInteger(id) || id < 1 || id > 2147483647)) return { error: 'Invalid product ID.' };
    const parsed = productInputSchema.safeParse({
        ...Object.fromEntries(form),
        parentSku: form.get('parentSku') || undefined,
        colorName: form.get('colorName') || undefined,
        colorHex: form.get('colorHex') || undefined, imageUrl: form.get('imageUrl') || null,
        active: form.get('active') === 'on',
    });
    if (!parsed.success) return { error: 'Enter valid product data. Use integer cents and a local /images/ path.' };
    let response: Response;
    try {
        response = await accountRequest(id ? `/admin/products/${id}` : '/products', {
            method: id ? 'PATCH' : 'POST', body: JSON.stringify(parsed.data),
        });
    } catch { return { error: 'Unable to save the product. Please try again.' }; }
    if (response.status === 400) return { error: 'Check the main SKU and provide both color fields.' };
    if (response.status === 409) return { error: 'SKU or color already exists.' };
    if (!response.ok) return { error: 'Unable to save the product.' };
    revalidatePath('/admin/products'); revalidatePath('/');
    return { success: 'Product saved.' };
}
export async function adjustStockAction(_state: ActionState, form: FormData): Promise<ActionState> {
    await requireAccount(true);
    const id = Number(form.get('id'));
    const adjustment = Number(form.get('adjustment'));
    if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !Number.isInteger(adjustment) || !adjustment || Math.abs(adjustment) > 2147483647) return { error: 'Enter a valid stock adjustment.' };
    let response: Response;
    try { response = await accountRequest(`/products/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ adjustment }) }); }
    catch { return { error: 'Unable to adjust stock.' }; }
    if (!response.ok) return { error: 'Stock adjustment rejected. Stock must stay within the supported range.' };
    revalidatePath('/admin/products'); revalidatePath('/');
    return { success: 'Stock updated.' };
}
