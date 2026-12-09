import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { internalApiKey } from './tests/support/api-config';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      name: 'E2E API',
      command: process.env.CI
        ? 'node --import=tsx src/seed-e2e.ts && node --import=tsx src/server-e2e.ts'
        : `${npm} run seed:e2e && ${npm} run start:e2e`,
      cwd: path.resolve(__dirname, '../api'),
      url: 'http://127.0.0.1:3101/health',
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '3101',
        API_INTERNAL_KEY: internalApiKey,
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      name: 'E2E frontend',
      command: `${npm} run build && ${npm} run start -- --hostname 127.0.0.1 --port 3100`,
      cwd: __dirname,
      url: 'http://localhost:3100/login',
      env: {
        NODE_ENV: 'production',
        E2E_TEST: '1',
        API_URL: 'http://127.0.0.1:3101',
        API_INTERNAL_KEY: internalApiKey,
      },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
