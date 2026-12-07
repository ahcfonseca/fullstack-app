import 'server-only';
import { z } from 'zod';
import { accountRequest } from './account';
import { adminProductSchema } from '@/features/admin/products.schema';
export async function getAdminProducts(offset: number) {
    const response = await accountRequest(`/admin/products?limit=20&offset=${offset}`);
    if (!response.ok) throw new Error('Unable to load product administration.');
    return z.object({ items: z.array(adminProductSchema), hasMore: z.boolean() }).parse(await response.json());
}
