import { z } from 'zod';

export const orderSchema = z.object({
    id: z.number().int().positive(),
    totalCents: z.number().int().positive(),
    createdAt: z.iso.datetime(),
});

export const ordersResponseSchema = z.object({
    items: z.array(orderSchema),
    hasMore: z.boolean(),
});

export type Order = z.infer<typeof orderSchema>;