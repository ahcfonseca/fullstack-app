import { Pool } from 'pg';
import * as argon2 from 'argon2';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development seed cannot run in production.');
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl || new URL(databaseUrl).pathname !== '/b2b') {
  throw new Error('Development seed must use the b2b database.');
}

const db = new Pool({ connectionString: databaseUrl });

try {
  const passwordHash = await argon2.hash('DevPassword123!', {
    type: argon2.argon2id,
  });

  const result = await db.query(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    ['customer@example.com', passwordHash, 'customer'],
  );

  console.log(
    result.rows.length
      ? 'Development customer created.'
      : 'Development customer already exists.',
  );
} finally {
  await db.end();
}
