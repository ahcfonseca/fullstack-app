import { readdir, readFile } from 'node:fs/promises';
import type { Pool } from 'pg';

type Migration = {
    name: string;
    sql: string;
};

export async function runMigrations(
    db: Pool,
    migrations: Migration[],
): Promise<void> {
    const client = await db.connect();

    let lockAcquired = false;
    let discardConnection = false;

    try {
        await client.query(
            'SELECT pg_advisory_lock($1, $2)',
            [74201, 1],
        );

        lockAcquired = true;

        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name text PRIMARY KEY,
                applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        `);

        const sortedMigrations = [...migrations].sort((a, b) =>
            a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
        );

        for (const migration of sortedMigrations) {
            await client.query('BEGIN');

            try {
                const existing = await client.query(
                    'SELECT name FROM schema_migrations WHERE name = $1',
                    [migration.name],
                );

                if (existing.rows.length > 0) {
                    await client.query('COMMIT');
                    continue;
                }

                await client.query(migration.sql);

                await client.query(
                    'INSERT INTO schema_migrations (name) VALUES ($1)',
                    [migration.name],
                );

                await client.query('COMMIT');
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            }
        }
    } finally {
        try {
            if (lockAcquired) {
                await client.query(
                    'SELECT pg_advisory_unlock($1, $2)',
                    [74201, 1],
                );
            }
        } catch (error) {
            discardConnection = true;
            throw error;
        } finally {
            client.release(discardConnection);
        }
    }
}

export async function loadMigrations(
    directory: URL,
): Promise<Migration[]> {
    const entries = await readdir(directory, {
        withFileTypes: true,
    });

    const filenames = entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
        .map((entry) => entry.name);

    return Promise.all(
        filenames.map(async (name) => ({
            name,
            sql: await readFile(
                new URL(name, directory),
                'utf8',
            ),
        })),
    );
}
