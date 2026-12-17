import { z } from 'zod';

export const checkoutSchema = z.object({
    items: z.array(
        z.object({
            variantId: z.number().int().min(1).max(2147483647),
            quantity: z.number().int().min(1).max(100),
        }),
    ).min(1).max(20),
}).refine(
    ({ items }) =>
        new Set(items.map((item) => item.variantId)).size === items.length,
    {
        message: 'Duplicate variant IDs are not allowed.',
        path: ['items'],
    },
);

export const checkoutResponseSchema = z.object({
    id: z.number().int().positive(),
    totalCents: z.number().int().positive(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export type CheckoutResult = z.infer<typeof checkoutResponseSchema>;

export const checkoutConflictSchema = z.object({
    code: z.enum([
        'STOCK_UNAVAILABLE',
        'IDEMPOTENCY_CONFLICT',
    ]),
    error: z.string(),
});

export const idempotencyKeySchema = z.string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/);