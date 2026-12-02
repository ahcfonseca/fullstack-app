import { z } from 'zod';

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
