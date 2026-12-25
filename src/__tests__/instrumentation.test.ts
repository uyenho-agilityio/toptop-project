// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/toptop',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BUYER_KEY_SECRET: 'k'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
};

// `getServerEnv` caches the first read, so each test loads fresh modules.
beforeEach(() => {
  vi.resetModules();
  for (const [name, value] of Object.entries(valid)) vi.stubEnv(name, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('register (server startup)', () => {
  it('should start when every secret is set', async () => {
    const { register } = await import('../instrumentation');

    await expect(register()).resolves.toBeUndefined();
  }, 20_000);

  it('should fail at startup and name the missing secret', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', undefined);
    const { register } = await import('../instrumentation');

    await expect(register()).rejects.toThrow(/GOOGLE_CLIENT_SECRET/);
  }, 20_000);
});
