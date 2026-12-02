import { Pool } from 'pg';
import { loadMigrations, runMigrations } from './database/migrations.js';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
}

const db = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
});

try {
    const migrations = await loadMigrations(
        new URL('../migrations/', import.meta.url),
    );

    await runMigrations(db, migrations);

    console.log('Database migrations completed.');
} finally {
    await db.end();
}
