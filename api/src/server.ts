import { buildApp } from './app.js';
import { loadConfig } from './config/env.js';

const config = loadConfig();

const { app, close } = buildApp(config.DATABASE_URL, {
  internalApiKey: config.API_INTERNAL_KEY,
  reserveStock: config.ORDER_RESERVATIONS_ENABLED,
});
const server = app.listen(config.PORT, config.HOST, () => {
  console.log(`API listening on ${config.HOST}:${config.PORT}`);
});

function shutdown() {
  server.close(async (error) => {
    await close();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
