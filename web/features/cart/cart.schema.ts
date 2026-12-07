import { z } from 'zod';
import { productSchema } from '@/features/products/product.schema';
export const savedCartSchema = z.object({ items: z.array(z.object({ product: productSchema, quantity: z.number().int().min(1).max(100) })).max(20) });
export const saveCartSchema = z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(100) })).max(20);
