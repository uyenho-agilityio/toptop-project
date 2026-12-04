// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from '../database/__tests__/test-db';
import { createAuth } from '../auth';
import { seedSampleData } from '../seed/seed';
import { DEV_SIGN_IN_PATH } from '../dev-sign-in';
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

describe('dev sign-in endpoint', () => {
  it('should not exist by default, even when NODE_ENV is development or test', async () => {
    const auth = createAuth(testDb.db, testEnv);

    const response = await postSignIn(auth, 'minh@moc-mac.test');

    expect(response.status).toBe(404);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('should set a session cookie for a sample account when the test flag is on', async () => {
    const auth = createAuth(testDb.db, testEnv, { testSignIn: true });

    const response = await postSignIn(auth, 'minh@moc-mac.test');

    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toMatch(/session_token=/);
  });

  it('should refuse an email that is not a sample account', async () => {
    const auth = createAuth(testDb.db, testEnv, { testSignIn: true });

    const response = await postSignIn(auth, 'stranger@example.com');

    expect(response.status).toBe(404);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});
