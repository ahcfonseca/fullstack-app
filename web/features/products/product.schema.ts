import { z } from 'zod';

export const productSchema = z.object({
  id: z.number().int().positive(),
  sku: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  category: z.enum(['phones', 'audio', 'wearables', 'other']),
  priceCents: z.number().int().positive(),
  imageUrl: z.string().nullable(),
  stock: z.number().int().nonnegative(),
});

export const productsResponseSchema = z.object({
  items: z.array(productSchema),
});
