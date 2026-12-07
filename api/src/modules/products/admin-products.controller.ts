import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { productDetailsSchema, productIdSchema, productIdentitySchema, parseProductListQuery } from './products.schema.js';
import { listAdminProducts, updateAdminProduct } from './admin-products.repository.js';
const editSchema = productIdentitySchema.extend({
    ...productDetailsSchema.shape,
    priceCents: z.number().int().min(1).max(2147483647),
    active: z.boolean(),
});
export function createAdminProductsController(db: Pool) {
    const list: RequestHandler = async (request, response) => {
        const parsed = parseProductListQuery(request.query);
        if (!parsed.success) {
            response.status(400).json({ error: parsed.error });
            return;
        }
        const rows = await listAdminProducts(db, parsed.data.limit + 1, parsed.data.offset);
        response.json({ items: rows.slice(0, parsed.data.limit), hasMore: rows.length > parsed.data.limit });
    };
    const update: RequestHandler = async (request, response) => {
        const id = productIdSchema.safeParse(request.params.id);
        const input = editSchema.safeParse(request.body);
        if (!id.success || !input.success) {
            response.status(400).json({ error: 'Invalid product data.' });
            return;
        }
        try {
            const product = await updateAdminProduct(db, id.data, input.data);
            if (!product) {
                response.status(404).json({ error: 'Product not found.' });
                return;
            }
            response.json(product);
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === '23505') {
                response.status(409).json({ error: 'SKU already exists.' });
                return;
            }
            throw error;
        }
    };
    return { list, update };
}
