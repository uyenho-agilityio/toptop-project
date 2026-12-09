// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { invitation, member, organization, user } from '../database/tables';
import { hasAccess, isSignIn, pendingInvitationFor } from '../access';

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
  // A suspended account that is still a member of an active Business.
  await testDb.db.insert(user).values({
    id: 'user-suspended',
    name: 'Suspended',
    email: 'suspended@example.com',
    status: 'suspended',
  });
  await testDb.db.insert(organization).values({
    id: 'biz-locked',
    name: 'Locked Business',
    slug: 'locked-business',
    sellerTypeCode: 'individual',
    status: 'suspended',
  });
  // An active account whose only Business is suspended.
  await testDb.db.insert(user).values({
    id: 'user-locked-biz',
    name: 'Locked Biz',
    email: 'locked-biz@example.com',
  });
  await testDb.db.insert(member).values([
    {
      id: 'member-suspended',
      organizationId: 'biz-a',
      userId: 'user-suspended',
      role: 'user',
    },
    {
      id: 'member-locked-biz',
      organizationId: 'biz-locked',
      userId: 'user-locked-biz',
      role: 'admin',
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

describe('hasAccess', () => {
  it('should allow an active member of an active Business', async () => {
    expect(await hasAccess(testDb.db, 'user-a')).toBe(true);
  });

  it('should block an account that is no longer a member', async () => {
    expect(await hasAccess(testDb.db, 'user-old')).toBe(false);
  });

  it('should block a suspended account', async () => {
    expect(await hasAccess(testDb.db, 'user-suspended')).toBe(false);
  });

  it('should block a member of a suspended Business', async () => {
    expect(await hasAccess(testDb.db, 'user-locked-biz')).toBe(false);
  });

  it('should block an unknown account', async () => {
    expect(await hasAccess(testDb.db, 'user-unknown')).toBe(false);
  });
});

describe('pendingInvitationFor', () => {
  beforeAll(async () => {
    await testDb.db.insert(invitation).values({
      id: 'invite-pending',
      organizationId: 'biz-a',
      email: 'invited@example.com',
      role: 'user',
      status: 'pending',
      expiresAt: inAWeek(),
      inviterId: 'user-a',
    });
  });

  it('should return the Business name for a pending, unexpired invitation', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'invited@example.com', new Date()),
    ).toEqual({ businessName: 'Business A' });
  });

  it('should match a mixed-case email to the lowercase email stored', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'Invited@Example.com', new Date()),
    ).toEqual({ businessName: 'Business A' });
  });

  it('should return nothing for an expired invitation', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'expired@example.com', new Date()),
    ).toBeNull();
  });

  it('should return nothing for a canceled invitation', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'canceled@example.com', new Date()),
    ).toBeNull();
  });

  it('should return nothing for an accepted invitation', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'accepted@example.com', new Date()),
    ).toBeNull();
  });

  it('should return nothing for an email with no invitation', async () => {
    expect(
      await pendingInvitationFor(testDb.db, 'nobody@example.com', new Date()),
    ).toBeNull();
  });
});
