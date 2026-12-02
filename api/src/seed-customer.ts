import * as argon2 from 'argon2';
import { Pool } from 'pg';
import { z } from 'zod';

const environmentSchema = z.object({
    DATABASE_URL: z.string().url().refine(
        (value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
    ),
    DEMO_CUSTOMER_EMAIL: z.string().trim().email(),
    DEMO_CUSTOMER_PASSWORD: z.string().min(16).max(128),
});

const parsed = environmentSchema.safeParse(process.env);

if (!parsed.success) {
    const fields = [...new Set(
        parsed.error.issues.map((issue) => issue.path.join('.')),
    )];
    throw new Error(`Invalid demo customer configuration: ${fields.join(', ')}.`);
}

const config = parsed.data;
const db = new Pool({
    connectionString: config.DATABASE_URL,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
});

try {
    const passwordHash = await argon2.hash(config.DEMO_CUSTOMER_PASSWORD, {
        type: argon2.argon2id,
    });

    const result = await db.query(
        `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, 'customer')
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [config.DEMO_CUSTOMER_EMAIL, passwordHash],
    );

    console.log(
        result.rows.length > 0
            ? 'Demo customer created.'
            : 'Customer already exists. No changes were made.',
    );
} finally {
    await db.end();
}
