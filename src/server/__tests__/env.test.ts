import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseServerEnv } from '../env';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/toptop',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BUYER_KEY_SECRET: 'k'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseServerEnv', () => {
  it('should return the parsed variables when all are set', () => {
    expect(parseServerEnv(valid)).toEqual({
      ...valid,
      PLATFORM_CONNECTION_MODE: 'off',
      SYSTEM_ADMIN_EMAIL: null,
    });
  });

  it('should throw and name the missing variable', () => {
    const withoutUrl: Record<string, string | undefined> = {
      ...valid,
      DATABASE_URL: undefined,
    };
    expect(() => parseServerEnv(withoutUrl)).toThrow(/DATABASE_URL/);
  });

  it('should read SYSTEM_ADMIN_EMAIL from configuration in lowercase', () => {
    const env = parseServerEnv({
      ...valid,
      SYSTEM_ADMIN_EMAIL: 'Owner@Example.com',
    });
    expect(env.SYSTEM_ADMIN_EMAIL).toBe('owner@example.com');
  });

  it('should start without a System Admin and log an error when SYSTEM_ADMIN_EMAIL is missing', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = parseServerEnv(valid);
    expect(env.SYSTEM_ADMIN_EMAIL).toBeNull();
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(/SYSTEM_ADMIN_EMAIL/),
    );
  });

  it('should start without a System Admin and log an error when SYSTEM_ADMIN_EMAIL is not an email', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = parseServerEnv({
      ...valid,
      SYSTEM_ADMIN_EMAIL: 'not-an-email',
    });
    expect(env.SYSTEM_ADMIN_EMAIL).toBeNull();
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(/SYSTEM_ADMIN_EMAIL/),
    );
  });
});
