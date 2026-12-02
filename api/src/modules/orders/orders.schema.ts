import { z } from 'zod';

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
