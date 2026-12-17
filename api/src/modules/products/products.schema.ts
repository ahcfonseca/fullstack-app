import { z } from 'zod';

export const productIdSchema = z.coerce.number().int().min(1).max(2147483647);

export const productIdentitySchema = z.object({
  parentSku: z.string().trim().min(1).optional(),
  colorName: z.string().trim().min(1).max(40).optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  sku: z.string().trim().min(1),
  name: z.string().trim().min(1),
});

export const productInventorySchema = z.object({
  priceCents: z.number().int().min(1).max(2147483647),
  stock: z.number().int().min(0).max(2147483647),
});

export function parseProductListQuery(query: {
  limit?: unknown;
  offset?: unknown;
  q?: unknown;
}) {
  const limitText = query.limit ?? '20';
  const offsetText = query.offset ?? '0';
  const limit = Number(limitText);
  const offset = Number(offsetText);
  const q = query.q ?? '';

  if (typeof q !== 'string') {
    return { success: false, error: 'q must be a single string.' } as const;
  }

  if (typeof limitText !== 'string' || typeof offsetText !== 'string') {
    return {
      success: false,
      error: 'limit and offset must each be a single string.',
    } as const;
  }

  if (!/^\d+$/.test(limitText) || !/^\d+$/.test(offsetText)) {
    return {
      success: false,
      error: 'limit and offset must contain only digits.',
    } as const;
  }

  if (
    !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
    !Number.isSafeInteger(offset) || offset < 0
  ) {
    return {
      success: false,
      error: 'limit must be an integer between 1 and 50, and offset must be a non-negative safe integer.',
    } as const;
  }

  return { success: true, data: { limit, offset, query: q } } as const;
}

export const stockAdjustmentSchema = z.object({
  adjustment: z.number()
    .int()
    .min(-2147483647)
    .max(2147483647)
    .refine((value) => value !== 0, {
      message: 'Adjustment must not be zero.',
    }),
});

export const productDetailsSchema = z.object({
  description: z.string().trim().max(500).default(''),
  category: z.enum([
    'phones',
    'audio',
    'wearables',
    'other',
  ]).default('other'),
  imageUrl: z.string()
    .trim()
    .max(2048)
    .regex(
      /^\/images\/[^\s?#]+$/,
      'Image URL must be a local path under /images/.',
    )
    .nullable()
    .default(null),
});
