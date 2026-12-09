// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  invitation,
  member,
  memberPermission,
  organization,
  rateLimit,
  user,
} from '../database/tables';
import { acceptInvitation } from '../accept-invitation';
import { hasAccess } from '../access';
import { hashToken, InvitationError } from '../invitations';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-02T10:00:00Z');
const TOKEN = 'tok-new-invitee-0123456789-abcdefghijklmnop';

let testDb: TestDb;

// Booting PGlite and applying the migrations takes a few seconds. Each test
// starts from the same seed, then runs as the app role, as in production.
beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

const accept = (
  overrides: Partial<Parameters<typeof acceptInvitation>[1]> = {},
) =>
  acceptInvitation(testDb.db, {
    token: TOKEN,
    userId: 'user-new',
    email: 'new@example.com',
    ip: '198.51.100.7',
    now: NOW,
    ...overrides,
  });

// The HTTP status of a refused call, or null when it succeeded.
const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof InvitationError) return error.status;
    throw error;
  }
  return null;
};

// Inserts an invitation with the token hash, as T-11 creates it.
const addInvitation = async (
  overrides: Partial<typeof invitation.$inferInsert> = {},
) => {
  await testDb.db.insert(invitation).values({
    id: 'invite-new',
    organizationId: 'biz-a',
    email: 'new@example.com',
    role: 'user',
    expiresAt: new Date(NOW.getTime() + 7 * DAY),
    inviterId: 'user-a',
    tokenHash: await hashToken(TOKEN),
    ...overrides,
  });
};

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-new',
    name: 'Minh',
    email: 'new@example.com',
  });
  await testDb.db.insert(organization).values({
    id: 'biz-locked',
    name: 'Locked Business',
    slug: 'locked-business',
    sellerTypeCode: 'individual',
    status: 'suspended',
  });
  await testDb.actAsApp();
});

describe('acceptInvitation', () => {
  it('should add the invited person to the invitation Business as a User and mark the invitation accepted', async () => {
    await addInvitation();

    await expect(accept()).resolves.toEqual({ businessId: 'biz-a' });

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db
      .select()
      .from(member)
      .where(eq(member.userId, 'user-new'));
    const [inv] = await testDb.db
      .select()
      .from(invitation)
      .where(eq(invitation.id, 'invite-new'));
    await testDb.actAsApp();

    expect(row).toMatchObject({ organizationId: 'biz-a', role: 'user' });
    expect(inv.status).toBe('accepted');
  });

  it('should let the new member into the app, with Overview granted as View', async () => {
    await addInvitation();
    await accept();

    expect(await hasAccess(testDb.db, 'user-new')).toBe(true);

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db
      .select({
        moduleCode: memberPermission.moduleCode,
        levelCode: memberPermission.levelCode,
      })
      .from(memberPermission)
      .innerJoin(member, eq(memberPermission.memberId, member.id))
      .where(eq(member.userId, 'user-new'));
    await testDb.actAsApp();

    expect(row).toEqual({ moduleCode: 'overview', levelCode: 'view' });
  });

  it('should refuse a Google account whose email is not the invited email, with 403, and change nothing', async () => {
    await addInvitation();

    expect(await refusal(accept({ email: 'someone-else@example.com' }))).toBe(
      403,
    );
    expect(await hasAccess(testDb.db, 'user-new')).toBe(false);
  });

  it('should refuse an account that already belongs to a Business, with 409', async () => {
    await addInvitation();
    await testDb.client.exec('reset role;');
    await testDb.db.insert(member).values({
      id: 'member-new-other',
      organizationId: 'biz-b',
      userId: 'user-new',
      role: 'user',
    });
    await testDb.actAsApp();

    expect(await refusal(accept())).toBe(409);
  });

  it.each([
    ['an expired invitation', { expiresAt: new Date(NOW.getTime() - 1) }],
    ['a revoked invitation', { status: 'canceled' }],
    ['an invitation to a suspended Business', { organizationId: 'biz-locked' }],
  ])('should refuse %s with 404', async (_label, overrides) => {
    await addInvitation(overrides);

    expect(await refusal(accept())).toBe(404);
  });

  it('should refuse a second invitation once the account has joined a Business, with 409 (Q-AUTH-6)', async () => {
    await addInvitation();
    await accept();
    await testDb.client.exec('reset role;');
    await testDb.db.insert(invitation).values({
      id: 'invite-second',
      organizationId: 'biz-b',
      email: 'new@example.com',
      role: 'user',
      expiresAt: new Date(NOW.getTime() + 7 * DAY),
      inviterId: 'user-b',
      tokenHash: await hashToken(
        'tok-second-invitee-0123456789-abcdefghijklmn',
      ),
    });
    await testDb.actAsApp();

    expect(
      await refusal(
        accept({ token: 'tok-second-invitee-0123456789-abcdefghijklmn' }),
      ),
    ).toBe(409);
    expect(await hasAccess(testDb.db, 'user-new')).toBe(true);
  });

  it('should refuse a suspended account with 423 and leave the invitation pending', async () => {
    await addInvitation();
    await testDb.client.exec('reset role;');
    await testDb.db
      .update(user)
      .set({ status: 'suspended' })
      .where(eq(user.id, 'user-new'));
    await testDb.actAsApp();

    expect(await refusal(accept())).toBe(423);

    await testDb.client.exec('reset role;');
    const [inv] = await testDb.db
      .select()
      .from(invitation)
      .where(eq(invitation.id, 'invite-new'));
    const members = await testDb.db
      .select()
      .from(member)
      .where(eq(member.userId, 'user-new'));
    await testDb.actAsApp();
    expect(inv.status).toBe('pending');
    expect(members).toHaveLength(0);
  });

  it('should refuse an unknown token with 404', async () => {
    await addInvitation();

    expect(await refusal(accept({ token: 'not-a-real-token' }))).toBe(404);
  });

  it('should accept an invitation once: a second use with the same token is 404', async () => {
    await addInvitation();
    await accept();
    // Remove the membership, so only the single-use status can refuse the link.
    await testDb.client.exec('reset role;');
    await testDb.db.delete(member).where(eq(member.userId, 'user-new'));
    await testDb.actAsApp();

    expect(await refusal(accept())).toBe(404);
  });
});

describe('acceptInvitation rate limit (10 per minute per IP)', () => {
  it('should answer the 11th attempt from one IP with 429 and still serve another IP', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(await refusal(accept({ token: `guess-${attempt}` }))).toBe(404);
    }
    expect(await refusal(accept({ token: 'guess-11' }))).toBe(429);

    expect(
      await refusal(accept({ token: 'guess-12', ip: '198.51.100.8' })),
    ).toBe(404);
  });

  it('should count refused attempts, so failing guesses use up the limit', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await refusal(accept({ token: `guess-${attempt}` }));
    }

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db.select().from(rateLimit);
    await testDb.actAsApp();
    expect(row.count).toBe(10);
  });

  it('should reset the window one minute after its first attempt', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await refusal(accept({ token: `guess-${attempt}` }));
    }
    expect(await refusal(accept({ token: 'guess-11' }))).toBe(429);

    const later = new Date(NOW.getTime() + 61_000);
    expect(await refusal(accept({ token: 'guess-12', now: later }))).toBe(404);
  });
});

describe('acceptInvitation for an Admin invitation (T-124)', () => {
  it('should add the invited person as the Business Admin when the invitation role is admin', async () => {
    // A new Business with no Admin yet (T-124 creates it this way).
    await testDb.client.exec('reset role;');
    await testDb.db.insert(organization).values({
      id: 'biz-new',
      name: 'New Business',
      slug: 'new-business',
    });
    await testDb.actAsApp();
    await addInvitation({ role: 'admin', organizationId: 'biz-new' });

    await expect(accept()).resolves.toEqual({ businessId: 'biz-new' });

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db
      .select()
      .from(member)
      .where(eq(member.userId, 'user-new'));
    await testDb.actAsApp();
    expect(row).toMatchObject({ organizationId: 'biz-new', role: 'admin' });
  });
});
