import { defineConfig, devices } from '@playwright/test';

// End-to-end tests (spec m2-import-entry, Testing: Playwright flows). They run the
// app with `pnpm dev` against the database in E2E_DATABASE_URL (the table owner,
// the same one migrations use), in the `mock` platform mode. See
// src/__tests__/e2e/session.ts for what the database needs.

// Reads the local environment file (BETTER_AUTH_SECRET and the rest), if it exists.
// Node's default is `.env`, which this project does not use.
try {
  process.loadEnvFile('.env.local');
} catch {
  // No local file: the variables must come from the shell.
}

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;
// A test-only token key (32 zero bytes) for the test server's mock tokens.
const E2E_TOKEN_KEY = Buffer.alloc(32).toString('base64');

export default defineConfig({
  testDir: 'src/__tests__/e2e',
  // The tests share one database, so they run one after another.
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm dev',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PLATFORM_CONNECTION_MODE: 'mock',
      PLATFORM_TOKEN_KEY: process.env.PLATFORM_TOKEN_KEY ?? E2E_TOKEN_KEY,
    },
  },
});
