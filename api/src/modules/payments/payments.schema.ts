import { z } from 'zod';

export const paymentEventSchema = z.object({
    eventId: z.string()
        .trim()
        .min(1)
        .max(128)
        .regex(/^[A-Za-z0-9_-]+$/),
    orderId: z.number()
        .int()
        .min(1)
        .max(2147483647),
});
