import { z } from 'zod';

export const registerUserSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(15).max(128),
});