import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';

export function createDatabasePool(databaseUrl: string, databaseCa?: string): Pool {
  const db = new Pool({
    connectionString: databaseUrl,
    ssl: databaseCa ? { ca: databaseCa, rejectUnauthorized: true } : undefined,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    max: 5,
    idleTimeoutMillis: 5000,
  });

  if (process.env.VERCEL === '1') {
    attachDatabasePool(db);
  }

  return db;
}
