import { describe, expect, it } from 'vitest';
import { serverEnvSchema } from '../env';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/toptop',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BUYER_KEY_SECRET: 'k'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
};

describe('serverEnvSchema', () => {
  it('should accept a complete environment', () => {
    expect(serverEnvSchema.safeParse(valid).success).toBe(true);
  });

  it('should reject an auth secret shorter than 32 characters', () => {
    expect(
      serverEnvSchema.safeParse({ ...valid, BETTER_AUTH_SECRET: 'short' })
        .success,
    ).toBe(false);
  });

  it('should reject a buyer key secret that is missing or shorter than 32 characters', () => {
    expect(
      serverEnvSchema.safeParse({ ...valid, BUYER_KEY_SECRET: undefined })
        .success,
    ).toBe(false);
    expect(
      serverEnvSchema.safeParse({ ...valid, BUYER_KEY_SECRET: 'short' })
        .success,
    ).toBe(false);
  });

  it('should reject a base URL that is not a URL', () => {
    expect(
      serverEnvSchema.safeParse({ ...valid, BETTER_AUTH_URL: 'localhost' })
        .success,
    ).toBe(false);
  });

  it('should default the platform connection mode to off, with no platform secrets', () => {
    const parsed = serverEnvSchema.parse(valid);
    expect(parsed.PLATFORM_CONNECTION_MODE).toBe('off');
    expect(parsed.PLATFORM_TOKEN_KEY).toBeUndefined();
  });

  it('should refuse the mock mode when the token key is missing', () => {
    expect(
      serverEnvSchema.safeParse({ ...valid, PLATFORM_CONNECTION_MODE: 'mock' })
        .success,
    ).toBe(false);
  });

  it('should refuse a token key that is not 32 bytes in base64', () => {
    expect(
      serverEnvSchema.safeParse({
        ...valid,
        PLATFORM_CONNECTION_MODE: 'mock',
        PLATFORM_TOKEN_KEY: Buffer.from('short').toString('base64'),
      }).success,
    ).toBe(false);
  });

  it('should accept the mock mode with a 32-byte token key', () => {
    expect(
      serverEnvSchema.safeParse({
        ...valid,
        PLATFORM_CONNECTION_MODE: 'mock',
        PLATFORM_TOKEN_KEY: Buffer.alloc(32, 7).toString('base64'),
      }).success,
    ).toBe(true);
  });
});
