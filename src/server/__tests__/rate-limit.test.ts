// @vitest-environment node
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createTestDb, type TestDb } from '../database/__tests__/test-db';
import { createAuth } from '../auth';
import { fakeGoogleAccount, startGoogleSignIn, testEnv } from './google';

let testDb: TestDb;
let auth: ReturnType<typeof createAuth>;

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.actAsApp();
  auth = createAuth(testDb.db, testEnv);
}, 30_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await testDb.client.close();
});

describe('sign-in rate limit (10 attempts per minute per IP)', () => {
  it('should allow 10 attempts from one IP, answer the 11th with 429, and still serve another IP', async () => {
    fakeGoogleAccount('someone@example.com');

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect((await startGoogleSignIn(auth, '198.51.100.7')).status).toBe(200);
    }
    const blocked = await startGoogleSignIn(auth, '198.51.100.7');
    expect(blocked.status).toBe(429);

    expect((await startGoogleSignIn(auth, '198.51.100.8')).status).toBe(200);
  });
});
