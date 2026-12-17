import { z } from 'zod';

const variantSchema = z.object({
  id: z.number().int().positive(),
  sku: z.string().min(1),
  colorName: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  priceCents: z.number().int().positive(),
  imageUrl: z.string().nullable(),
  stock: z.number().int().nonnegative(),
});

export const productSchema = z.object({
  id: z.number().int().positive(),
  sku: z.string().min(1),
  variants: z.array(variantSchema).optional(),
  colorName: variantSchema.shape.colorName.optional(),
  colorHex: variantSchema.shape.colorHex.optional(),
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
