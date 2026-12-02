// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { invitation, member, organization, user } from '../database/tables';
import { assertSystemAdmin, createBusiness } from '../business';
import { hashToken, InvitationError } from '../invitations';

const APP_URL = 'https://toptop.example';
const NOW = new Date('2026-12-02T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const SYSTEM_ADMIN_ID = 'user-sys';

let testDb: TestDb;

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
    id: SYSTEM_ADMIN_ID,
    name: 'System Admin',
    email: 'sysadmin@example.com',
  });
  await testDb.actAsApp();
});

const create = (
  input: { name: string; adminEmail: string },
  now = NOW,
  isSystemAdmin = true,
) =>
  createBusiness(testDb.db, {
    ...input,
    isSystemAdmin,
    systemAdminUserId: SYSTEM_ADMIN_ID,
    appUrl: APP_URL,
    now,
  });

const invitationsOf = (businessId: string) =>
  testDb.db
    .select()
    .from(invitation)
    .where(eq(invitation.organizationId, businessId));

describe('createBusiness', () => {
  it('should create an active Business with a slug and no members', async () => {
    const result = await create({
      name: 'Lan Shop',
      adminEmail: 'lan@example.com',
    });

    const [row] = await testDb.db
      .select()
      .from(organization)
      .where(eq(organization.id, result.business.id));
    expect(row).toMatchObject({ name: 'Lan Shop', status: 'active' });
    expect(row.slug).toMatch(/^lan-shop-[a-z0-9]+$/);
    const members = await testDb.db
      .select()
      .from(member)
      .where(eq(member.organizationId, result.business.id));
    expect(members).toHaveLength(0);
  });

  it('should invite the Admin with role admin, a 7-day expiry and the System Admin as inviter', async () => {
    const result = await create({
      name: 'Lan Shop',
      adminEmail: 'Lan@Example.com',
    });

    expect(result.invitation).toMatchObject({
      email: 'lan@example.com',
      role: 'admin',
      status: 'pending',
      organizationId: result.business.id,
      inviterId: SYSTEM_ADMIN_ID,
    });
    expect(result.invitation.expiresAt.getTime()).toBe(NOW.getTime() + 7 * DAY);
  });

  it('should return a link to the invitation page and store only the token hash', async () => {
    const result = await create({
      name: 'Lan Shop',
      adminEmail: 'lan@example.com',
    });

    expect(result.link).toMatch(/^https:\/\/toptop\.example\/invite\/[\w-]+$/);
    const token = result.link.split('/invite/')[1];
    expect(result.invitation.tokenHash).toBe(await hashToken(token));
    expect(result.invitation.tokenHash).not.toBe(token);
  });

  it('should create exactly one Admin invitation for the Business', async () => {
    const result = await create({
      name: 'Lan Shop',
      adminEmail: 'lan@example.com',
    });

    const rows = await invitationsOf(result.business.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe('admin');
  });

  it('should refuse a name that another Business already uses, with 409', async () => {
    await expect(
      create({ name: 'Business A', adminEmail: 'lan@example.com' }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'A Business with this name already exists',
    });
  });

  it('should refuse an Admin email whose account already belongs to a Business, with 409', async () => {
    await expect(
      create({ name: 'Lan Shop', adminEmail: 'admin-a@example.com' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should create nothing when the Admin email is refused', async () => {
    await create({ name: 'Lan Shop', adminEmail: 'admin-a@example.com' }).catch(
      () => undefined,
    );

    const rows = await testDb.db
      .select()
      .from(organization)
      .where(eq(organization.name, 'Lan Shop'));
    expect(rows).toHaveLength(0);
  });

  it('should refuse anyone who is not the System Admin, with 403, and create nothing', async () => {
    await expect(
      create({ name: 'Lan Shop', adminEmail: 'lan@example.com' }, NOW, false),
    ).rejects.toMatchObject({ status: 403 });

    const rows = await testDb.db
      .select()
      .from(organization)
      .where(eq(organization.name, 'Lan Shop'));
    expect(rows).toHaveLength(0);
  });

  it('should refuse the 21st Business created by one System Admin within an hour, with 429', async () => {
    for (let index = 1; index <= 20; index += 1) {
      await create({
        name: `Shop ${index}`,
        adminEmail: `admin${index}@example.com`,
      });
    }

    await expect(
      create({ name: 'Shop 21', adminEmail: 'admin21@example.com' }),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('should throw an InvitationError for a refused request', async () => {
    await expect(
      create({ name: 'Business A', adminEmail: 'lan@example.com' }),
    ).rejects.toBeInstanceOf(InvitationError);
  });
});

describe('one Admin per Business', () => {
  it('should reject a second Admin member in the same Business', async () => {
    const result = await create({
      name: 'Lan Shop',
      adminEmail: 'lan@example.com',
    });
    await testDb.client.exec('reset role');
    await testDb.db.insert(user).values({
      id: 'user-second',
      name: 'Second',
      email: 'second@example.com',
    });
    await testDb.db.insert(member).values({
      id: 'member-first',
      organizationId: result.business.id,
      userId: 'user-second',
      role: 'admin',
    });
    await testDb.db.insert(user).values({
      id: 'user-third',
      name: 'Third',
      email: 'third@example.com',
    });

    await expect(
      testDb.db.insert(member).values({
        id: 'member-second',
        organizationId: result.business.id,
        userId: 'user-third',
        role: 'admin',
      }),
    ).rejects.toThrow();
  });
});

describe('assertSystemAdmin', () => {
  it('should let the System Admin through', () => {
    expect(() => assertSystemAdmin(true)).not.toThrow();
  });

  it('should refuse anyone else with 403', () => {
    expect(() => assertSystemAdmin(false)).toThrow(InvitationError);
    expect(() => assertSystemAdmin(false)).toThrow(
      'Only the System Admin can create a Business',
    );
  });
});
