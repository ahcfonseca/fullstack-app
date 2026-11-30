import { z } from 'zod';

export const userSchema = z.object({
    id: z.number().int().positive(),
    email: z.string().email(),
    role: z.enum(['customer', 'admin']),
});

export type User = z.infer<typeof userSchema>;