import { z } from 'zod';
import { productSchema } from '@/features/products/product.schema';
export const adminProductSchema = productSchema.extend({ active: z.boolean() });
export type AdminProduct = z.infer<typeof adminProductSchema>;
export const productInputSchema = z.object({
    parentSku: z.string().trim().optional(),
    colorName: z.string().trim().max(40).optional(),
    colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    sku: z.string().trim().min(1), name: z.string().trim().min(1),
    description: z.string().trim().max(500),
    category: z.enum(['phones', 'audio', 'wearables', 'other']),
    priceCents: z.coerce.number().int().min(1).max(2147483647),
    stock: z.coerce.number().int().min(0).max(2147483647),
    imageUrl: z.string().max(2048).regex(/^\/images\/[^\s?#]+$/).nullable(),
    active: z.boolean(),
});
