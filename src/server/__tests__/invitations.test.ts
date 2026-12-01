// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { invitation, member, organization, user } from '../database/tables';
import {
  createInvitation,
  invitationScopeFor,
  hashToken,
  listInvitations,
  revokeInvitation,
} from '../invitations';

const APP_URL = 'https://toptop.example';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userOfA = { businessId: 'biz-a', userId: 'user-c' };

let testDb: TestDb;

// Booting PGlite and applying the migrations takes a few seconds. Each test
// starts from the same seed, then runs as the app role, as in production.
beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'Minh',
    email: 'minh@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  await testDb.actAsApp();
});

const create = (
  scope: { businessId: string; userId: string },
  email: string,
  now = new Date(),
) => createInvitation(testDb.db, scope, { email, appUrl: APP_URL, now });

describe('createInvitation', () => {
  it('should create an Invited User invitation and return its link', async () => {
    const result = await create(adminA, 'new@example.com');

    expect(result.invitation).toMatchObject({
      email: 'new@example.com',
      role: 'user',
      status: 'pending',
      organizationId: 'biz-a',
      inviterId: 'user-a',
    });
    expect(result.link).toMatch(/^https:\/\/toptop\.example\/invite\/[\w-]+$/);
  });

  it('should use a random token of at least 32 bytes and store only its hash', async () => {
    const result = await create(adminA, 'hash@example.com');
    const token = result.link.split('/invite/')[1];

    // 32 random bytes in base64url is 43 characters.
    expect(token.length).toBeGreaterThanOrEqual(43);

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db
      .select()
      .from(invitation)
      .where(eq(invitation.id, result.invitation.id));
    await testDb.actAsApp();
    expect(row.tokenHash).toBe(await hashToken(token));
    expect(row.tokenHash).not.toContain(token);
  });

  it('should expire the invitation 7 days after it is created', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const result = await create(adminA, 'expiry@example.com', now);

    expect(result.invitation.expiresAt.toISOString()).toBe(
      new Date(now.getTime() + 7 * DAY).toISOString(),
    );
  });

  it('should reject a caller who is a User of the Business with 403', async () => {
    await expect(create(userOfA, 'nope@example.com')).rejects.toMatchObject({
      status: 403,
    });
  });

  it('should reject the 21st invitation from one Admin within an hour with 429', async () => {
    const now = new Date('2026-12-01T10:00:00Z');
    for (let i = 0; i < 20; i++) {
      await create(adminA, `bulk${i}@example.com`, now);
    }

    await expect(create(adminA, 'over@example.com', now)).rejects.toMatchObject(
      { status: 429 },
    );
  });

  it('should allow invitations again once the hour has passed', async () => {
    const start = new Date('2026-12-01T10:00:00Z');
    for (let i = 0; i < 20; i++) {
      await create(adminA, `hour${i}@example.com`, start);
    }

    const later = new Date(start.getTime() + HOUR + 1);
    await expect(
      create(adminA, 'later@example.com', later),
    ).resolves.toMatchObject({ invitation: { email: 'later@example.com' } });
  });
});

describe('listInvitations', () => {
  it('should list only this Business invitations, with their status', async () => {
    // The seed holds one invitation for each Business.
    const rows = await listInvitations(testDb.db, adminA, new Date());

    expect(rows.map(row => row.email)).toEqual(['invitee-a@example.com']);
    expect(rows[0].status).toBe('invited');
  });

  it('should show a pending invitation past its expiry as Expired', async () => {
    await testDb.client.exec('reset role;');
    await testDb.db.insert(invitation).values({
      id: 'invite-old',
      organizationId: 'biz-a',
      email: 'old@example.com',
      role: 'user',
      expiresAt: new Date(Date.now() - DAY),
      inviterId: 'user-a',
    });
    await testDb.actAsApp();

    const rows = await listInvitations(testDb.db, adminA, new Date());

    expect(rows.find(row => row.id === 'invite-old')?.status).toBe('expired');
  });

  it('should reject a caller who is a User of the Business with 403', async () => {
    await expect(
      listInvitations(testDb.db, userOfA, new Date()),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('revokeInvitation', () => {
  it('should set the invitation to Revoked', async () => {
    const [seed] = await listInvitations(testDb.db, adminA, new Date());

    await revokeInvitation(testDb.db, adminA, seed.id);

    const [after] = await listInvitations(testDb.db, adminA, new Date());
    expect(after.status).toBe('revoked');
  });

  it('should not revoke an invitation of another Business (404)', async () => {
    await expect(
      revokeInvitation(testDb.db, adminA, 'invite-b'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should reject a caller who is a User of the Business with 403', async () => {
    await expect(
      revokeInvitation(testDb.db, userOfA, 'invite-a'),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('should leave the Business row unchanged', async () => {
    await create(adminA, 'untouched@example.com');

    await testDb.client.exec('reset role;');
    const [org] = await testDb.db
      .select()
      .from(organization)
      .where(eq(organization.id, 'biz-a'));
    await testDb.actAsApp();
    expect(org.status).toBe('active');
  });
});

describe('invitationScopeFor', () => {
  it('should return the Business of an active member', async () => {
    await expect(invitationScopeFor(testDb.db, 'user-a')).resolves.toEqual({
      businessId: 'biz-a',
      userId: 'user-a',
    });
  });

  it('should reject an account with no Business (403)', async () => {
    await expect(
      invitationScopeFor(testDb.db, 'user-nobody'),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('should reject a member of a suspended Business (403)', async () => {
    await testDb.client.exec(
      `reset role; update organization set status = 'suspended' where id = 'biz-a'; set role toptop_app;`,
    );

    await expect(invitationScopeFor(testDb.db, 'user-a')).rejects.toMatchObject(
      { status: 403 },
    );
  });
});
