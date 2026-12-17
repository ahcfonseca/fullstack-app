import { z } from 'zod';

export const orderSchema = z.object({
    id: z.number().int().positive(),
    totalCents: z.number().int().positive(),
    createdAt: z.iso.datetime(),
    paymentStatus: z.enum(['pending', 'paid']),
    orderStatus: z.enum(['placed', 'cancelled', 'expired']),
    reservationExpiresAt: z.iso.datetime().nullable(),
});

export const ordersResponseSchema = z.object({
    items: z.array(orderSchema),
    hasMore: z.boolean(),
});

export type Order = z.infer<typeof orderSchema>;

export const orderItemSchema = z.object({
    imageUrl: z.string().optional(),
    sku: z.string().optional(),
    colorName: z.string().optional(),
    productId: z.number().int().positive(),
    name: z.string(),
    quantity: z.number().int().positive(),
    unitPriceCents: z.number().int().positive(),
});

export const orderDetailsSchema = orderSchema.extend({
    items: z.array(orderItemSchema),
});

export type OrderDetails = z.infer<typeof orderDetailsSchema>;
