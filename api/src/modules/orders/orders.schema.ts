import { z } from 'zod';

export const orderIdSchema = z.coerce.number().int().min(1).max(2147483647);

export const idempotencyKeySchema = z.string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/)
  .optional();

export const orderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.number().int().min(1).max(2147483647),
      quantity: z.number().int().min(1).max(100),
    }),
  ).min(1).max(20),
}).refine(
  ({ items }) =>
    new Set(items.map((item) => item.productId)).size === items.length,
  {
    message: 'Duplicate product IDs are not allowed.',
    path: ['items'],
  },
);

export const listOrdersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0),
});