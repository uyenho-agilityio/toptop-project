// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { dataChangeLog, member, user } from '../database/tables';
import { createInvitation, revokeInvitation } from '../invitations';
import { removeMember } from '../members';
import { setModuleAccess } from '../module-access';

// The four Admin actions write their change-log entries (T-08, Q-LOG-1).

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const now = new Date('2026-12-03T10:00:00Z');
const APP_URL = 'https://app.example.com';

const entries = () =>
  withBusiness(testDb.db, adminA, ({ tx }) => tx.select().from(dataChangeLog));

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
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

describe('setModuleAccess change log', () => {
  it('should log the module, the level before and after when access is granted', async () => {
    await setModuleAccess(testDb.db, adminA, {
      memberId: 'member-c',
      module: 'sales',
      level: 'view',
    });

    const [row] = await entries();
    expect(row).toMatchObject({
      action: 'member.access_changed',
      recordType: 'member',
      recordId: 'member-c',
      before: { module: 'sales', level: 'none' },
      after: { module: 'sales', level: 'view' },
    });
  });

  it('should log nothing when the level does not change', async () => {
    await setModuleAccess(testDb.db, adminA, {
      memberId: 'member-c',
      module: 'sales',
      level: 'view',
    });
    await setModuleAccess(testDb.db, adminA, {
      memberId: 'member-c',
      module: 'sales',
      level: 'view',
    });

    expect(await entries()).toHaveLength(1);
  });
});

describe('removeMember change log', () => {
  it('should log the removed member email and role', async () => {
    await withBusiness(testDb.db, adminA, context =>
      removeMember(context, 'member-c'),
    );

    const [row] = await entries();
    expect(row).toMatchObject({
      action: 'member.removed',
      recordType: 'member',
      recordId: 'member-c',
      before: { email: 'minh@example.com', role: 'user' },
      after: null,
    });
  });

  it('should log nothing when the Admin removal is refused', async () => {
    await expect(
      withBusiness(testDb.db, adminA, context =>
        removeMember(context, 'member-a'),
      ),
    ).rejects.toThrow();

    expect(await entries()).toEqual([]);
  });
});

describe('invitation change log', () => {
  it('should log the new invitation with its email, role and expiry', async () => {
    const created = await createInvitation(testDb.db, adminA, {
      email: 'new@example.com',
      appUrl: APP_URL,
      now,
    });

    const [row] = await entries();
    expect(row).toMatchObject({
      action: 'invitation.created',
      recordType: 'invitation',
      recordId: created.invitation.id,
      before: null,
      after: {
        email: 'new@example.com',
        role: 'user',
        expiresAt: created.invitation.expiresAt.toISOString(),
      },
    });
  });

  it('should log the status before and after a revoke', async () => {
    await revokeInvitation(testDb.db, adminA, 'invite-a', now);

    const [row] = await entries();
    expect(row).toMatchObject({
      action: 'invitation.revoked',
      recordType: 'invitation',
      recordId: 'invite-a',
      before: { status: 'pending' },
      after: { status: 'canceled' },
    });
  });

  it('should log nothing when the invitation is not found', async () => {
    await expect(
      revokeInvitation(testDb.db, adminA, 'missing-invite', now),
    ).rejects.toThrow();

    expect(await entries()).toEqual([]);
  });
});
