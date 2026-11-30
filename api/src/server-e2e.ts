const databaseUrl = process.env.DATABASE_URL;

if (
  process.env.NODE_ENV !== 'test' ||
  !databaseUrl ||
  new URL(databaseUrl).pathname !== '/b2b_e2e'
) {
  throw new Error('E2E server must use the b2b_e2e test database.');
}

await import('./server.js');

export {};
