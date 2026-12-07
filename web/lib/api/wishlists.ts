import 'server-only';
import { z } from 'zod';
import { accountRequest } from './account';
import { productSchema } from '@/features/products/product.schema';
export const wishlistSchema = z.object({ id: z.number().int().positive(), name: z.string() });
export const wishlistDetailsSchema = wishlistSchema.extend({ items: z.array(productSchema.extend({ active: z.boolean() })) });
export async function getWishlists() {
    const response = await accountRequest('/wishlists');
    if (!response.ok) throw new Error('Unable to load wishlists.');
    return z.object({ items: z.array(wishlistSchema) }).parse(await response.json()).items;
}
export async function getWishlist(id: number) {
    const response = await accountRequest(`/wishlists/${id}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Unable to load the wishlist.');
    return wishlistDetailsSchema.parse(await response.json());
}
