import { z } from 'zod';

const environmentSchema = z.object({
    NODE_ENV: z.enum([
        'development',
        'test',
        'production',
    ]).default('development'),

    DATABASE_URL: z.string().url().refine(
        (value) => {
            const protocol = new URL(value).protocol;

            return protocol === 'postgres:' || protocol === 'postgresql:';
        },
        'DATABASE_URL must use PostgreSQL.',
    ),

    API_INTERNAL_KEY: z.string()
        .regex(/^[a-f0-9]{64}$/i)
        .optional(),

    HOST: z.string().trim().min(1).default('127.0.0.1'),

    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    ORDER_RESERVATIONS_ENABLED: z.enum(['0', '1']).default('0')
        .transform((value) => value === '1'),
}).superRefine((config, context) => {
    if (
        config.NODE_ENV === 'production' &&
        !config.API_INTERNAL_KEY
    ) {
        context.addIssue({
            code: 'custom',
            path: ['API_INTERNAL_KEY'],
            message: 'API_INTERNAL_KEY is required in production.',
        });
    }
});

export function loadConfig() {
    const result = environmentSchema.safeParse(process.env);

    if (!result.success) {
        const fields = [
            ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
        ];

        throw new Error(
            `Invalid environment configuration: ${fields.join(', ')}.`,
        );
    }

    return result.data;
}
