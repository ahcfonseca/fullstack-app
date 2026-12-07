import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import * as repository from './wishlists.repository.js';
const idSchema = z.coerce.number().int().min(1).max(2147483647);
const createSchema = z.object({ name: z.string().trim().min(1).max(80) });
export function createWishlistsController(db: Pool) {
    const list: RequestHandler = async (_request, response) => {
        response.json({ items: await repository.listWishlists(db, response.locals.user.id) });
    };
    const create: RequestHandler = async (request, response) => {
        const parsed = createSchema.safeParse(request.body);
        if (!parsed.success) {
            response.status(400).json({ error: 'Invalid wishlist data.' });
            return;
        }
        response.status(201).json(await repository.createWishlist(db, response.locals.user.id, parsed.data.name));
    };
    const get: RequestHandler = async (request, response) => {
        const id = idSchema.safeParse(request.params.id);
        if (!id.success) {
            response.status(400).json({ error: 'Invalid wishlist ID.' });
            return;
        }
        const list = await repository.findWishlist(db, response.locals.user.id, id.data);
        if (!list) {
            response.status(404).json({ error: 'Wishlist not found.' });
            return;
        }
        response.json({ ...list, items: await repository.listWishlistProducts(db, response.locals.user.id, id.data) });
    };
    const remove: RequestHandler = async (request, response) => {
        const id = idSchema.safeParse(request.params.id);
        if (!id.success) {
            response.status(400).json({ error: 'Invalid wishlist ID.' });
            return;
        }
        if (!await repository.deleteWishlist(db, response.locals.user.id, id.data)) {
            response.status(404).json({ error: 'Wishlist not found.' });
            return;
        }
        response.status(204).end();
    };
    const item = (method: 'put' | 'delete'): RequestHandler => async (request, response) => {
        const id = idSchema.safeParse(request.params.id);
        const productId = idSchema.safeParse(request.params.productId);
        if (!id.success || !productId.success) {
            response.status(400).json({ error: 'Invalid wishlist or product ID.' });
            return;
        }
        const customerId = response.locals.user.id;
        if (!await repository.findWishlist(db, customerId, id.data)) {
            response.status(404).json({ error: 'Wishlist not found.' });
            return;
        }
        if (method === 'put') {
            await repository.addWishlistProduct(db, customerId, id.data, productId.data);
            const items = await repository.listWishlistProducts(db, customerId, id.data);
            if (!items.some((item) => item.id === productId.data)) {
                response.status(404).json({ error: 'Product not found or inactive.' });
                return;
            }
        }
        else {
            await repository.removeWishlistProduct(db, customerId, id.data, productId.data);
        }
        response.status(204).end();
    };
    return { list, create, get, remove, item };
}
