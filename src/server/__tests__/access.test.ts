// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { invitation, user } from '../database/tables';
import { isSignIn } from '../access';

let testDb: TestDb;

const anHourAgo = () => new Date(Date.now() - 60 * 60 * 1000);
const inAWeek = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values({ id: 'user-old', name: 'Old', email: 'accepted@example.com' });
  await testDb.db.insert(invitation).values([
    {
      id: 'invite-expired',
      organizationId: 'biz-a',
      email: 'expired@example.com',
      role: 'user',
      expiresAt: anHourAgo(),
      inviterId: 'user-a',
    },
    {
      id: 'invite-canceled',
      organizationId: 'biz-a',
      email: 'canceled@example.com',
      role: 'user',
      status: 'canceled',
      expiresAt: inAWeek(),
      inviterId: 'user-a',
    },
    {
      // Accepted once, but the person is no longer a member (removed User).
      id: 'invite-accepted',
      organizationId: 'biz-a',
      email: 'accepted@example.com',
      role: 'user',
      status: 'accepted',
      expiresAt: inAWeek(),
      inviterId: 'user-a',
    },
  ]);
  await testDb.actAsApp();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

describe('isSignIn', () => {
  it('should allow an email with a pending, unexpired invitation', async () => {
    expect(await isSignIn(testDb.db, 'invitee-a@example.com')).toBe(true);
  });

  it('should allow a member of a Business', async () => {
    expect(await isSignIn(testDb.db, 'admin-b@example.com')).toBe(true);
  });

  it('should match a mixed-case Google email to the lowercase email Better Auth stores', async () => {
    expect(await isSignIn(testDb.db, 'Invitee-A@Example.com')).toBe(true);
  });

  it('should block an email with no invitation', async () => {
    expect(await isSignIn(testDb.db, 'stranger@example.com')).toBe(false);
  });

  it('should block an expired invitation', async () => {
    expect(await isSignIn(testDb.db, 'expired@example.com')).toBe(false);
  });

  it('should block a canceled invitation', async () => {
    expect(await isSignIn(testDb.db, 'canceled@example.com')).toBe(false);
  });

  it('should block an account whose invitation was accepted but who is no longer a member', async () => {
    expect(await isSignIn(testDb.db, 'accepted@example.com')).toBe(false);
  });
});
