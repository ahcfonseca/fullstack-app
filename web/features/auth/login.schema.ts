import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string()
    .min(1, 'Enter your password.')
    .max(128, 'Password must not exceed 128 characters.'),
});

export const loginResponseSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
