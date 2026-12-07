import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { CartProductUnavailable, readCart, replaceCart } from './carts.repository.js';
const cartSchema = z.object({ items: z.array(z.object({
        productId: z.number().int().min(1).max(2147483647),
        quantity: z.number().int().min(1).max(100),
    })).max(20) }).refine(({ items }) => new Set(items.map((item) => item.productId)).size === items.length);
export function createCartsController(db: Pool) {
    const get: RequestHandler = async (_request, response) => {
        response.json({ items: await readCart(db, response.locals.user.id) });
    };
    const replace: RequestHandler = async (request, response) => {
        const parsed = cartSchema.safeParse(request.body);
        if (!parsed.success) {
            response.status(400).json({ error: 'Invalid cart data.' });
            return;
        }
        try {
            await replaceCart(db, response.locals.user.id, parsed.data.items);
        }
        catch (error) {
            if (error instanceof CartProductUnavailable) {
                response.status(409).json({ error: 'A cart product no longer exists.' });
                return;
            }
            throw error;
        }
        response.status(204).end();
    };
    return { get, replace };
}
