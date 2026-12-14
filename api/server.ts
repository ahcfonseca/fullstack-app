import express from 'express';
import { readFileSync } from 'node:fs';
import { buildApp } from './src/app.js';
import { loadConfig } from './src/config/env.js';

const config = loadConfig();
const databaseUrl = new URL(config.DATABASE_URL);
const databaseCa = readFileSync(
    new URL('./certs/supabase-ca.crt', import.meta.url),
    'utf8',
);

// URL SSL parameters override the explicit TLS configuration in node-postgres.
databaseUrl.searchParams.delete('sslrootcert');
databaseUrl.searchParams.delete('sslmode');

const app: ReturnType<typeof express> = buildApp(
    databaseUrl.toString(),
    {
        internalApiKey: config.API_INTERNAL_KEY,
        databaseCa,
        reserveStock: config.ORDER_RESERVATIONS_ENABLED,
    },
).app;

export default app;
