'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { accountRequest } from '@/lib/api/account';
import type { ActionState } from './action-state';
const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254), displayName: z.string().trim().max(100) });
export async function updateProfileAction(_state: ActionState, form: FormData): Promise<ActionState> {
    const parsed = schema.safeParse({ email: form.get('email'), displayName: form.get('displayName') });
    if (!parsed.success) return { error: 'Enter a valid email and a name of at most 100 characters.' };
    let response: Response;
    try { response = await accountRequest('/profile', { method: 'PATCH', body: JSON.stringify(parsed.data) }); }
    catch { return { error: 'Unable to update your profile. Please sign in and try again.' }; }
    if (response.status === 409) return { error: 'Email already registered.' };
    if (!response.ok) return { error: 'Unable to update your profile.' };
    revalidatePath('/', 'layout');
    return { success: 'Profile updated.' };
}
