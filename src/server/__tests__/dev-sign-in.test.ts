// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from '../database/__tests__/test-db';
import { createAuth } from '../auth';
import { seedSampleData } from '../seed/seed';
import {
  DEV_SIGN_IN_PATH,
  getDevAccounts,
  isDevAccountPickerEnabled,
} from '../dev-sign-in';
import { BASE_URL, testEnv } from './google';

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
  await seedSampleData(testDb.db, 'development');
  await testDb.actAsApp();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

const postSignIn = (auth: ReturnType<typeof createAuth>, email: string) =>
  auth.handler(
    new Request(`${BASE_URL}/api/auth${DEV_SIGN_IN_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }),
  );

describe('isDevAccountPickerEnabled', () => {
  it('should be on in development and test', () => {
    expect(isDevAccountPickerEnabled('development')).toBe(true);
    expect(isDevAccountPickerEnabled('test')).toBe(true);
  });

  it('should be off in production', () => {
    expect(isDevAccountPickerEnabled('production')).toBe(false);
  });

  it('should be off when NODE_ENV is not set', () => {
    expect(isDevAccountPickerEnabled(undefined)).toBe(false);
  });
});

describe('getDevAccounts', () => {
  it('should list the sample accounts with their Business names', () => {
    const accounts = getDevAccounts('development');

    expect(accounts).toContainEqual({
      email: 'minh@moc-mac.test',
      name: 'Trần Minh',
      role: 'user',
      businessName: 'Mộc Mạc',
    });
    expect(accounts.find(account => account.role === 'system_admin')).toEqual(
      expect.objectContaining({ businessName: null }),
    );
  });

  it('should list nothing in production', () => {
    expect(getDevAccounts('production')).toEqual([]);
  });
});

describe('dev sign-in endpoint', () => {
  it('should set a session cookie for a sample account when enabled', async () => {
    const auth = createAuth(testDb.db, testEnv, true);

    const response = await postSignIn(auth, 'minh@moc-mac.test');

    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toMatch(/session_token=/);
  });

  it('should refuse an email that is not a sample account', async () => {
    const auth = createAuth(testDb.db, testEnv, true);

    const response = await postSignIn(auth, 'stranger@example.com');

    expect(response.status).toBe(404);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('should not exist when the picker is disabled', async () => {
    const auth = createAuth(testDb.db, testEnv, false);

    const response = await postSignIn(auth, 'minh@moc-mac.test');

    expect(response.status).toBe(404);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});
