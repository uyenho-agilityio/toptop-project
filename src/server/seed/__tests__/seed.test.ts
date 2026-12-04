// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE_ACCOUNTS } from '@/constants';
import { createTestDb, type TestDb } from '../../database/__tests__/test-db';
import {
  member,
  memberPermission,
  organization,
  shop,
  user,
} from '../../database/tables';
import { seedSampleData } from '../seed';

let testDb: TestDb;

const countRows = async (table: typeof user | typeof member) =>
  (await testDb.db.select().from(table)).length;

beforeAll(async () => {
  // Booting PGlite and applying the migrations takes a few seconds.
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

describe('seedSampleData', () => {
  it('should create the sample Businesses, accounts, shops and grants', async () => {
    await seedSampleData(testDb.db, 'development');

    expect(await testDb.db.select().from(organization)).toHaveLength(2);
    expect(await countRows(user)).toBe(SAMPLE_ACCOUNTS.length);
    // The System Admin is a user with no membership.
    expect(await countRows(member)).toBe(
      SAMPLE_ACCOUNTS.filter(account => account.memberId !== null).length,
    );
  });

  it('should give the Mộc Mạc Admin all modules through the role and the Users their View grants', async () => {
    const grants = await testDb.db
      .select()
      .from(memberPermission)
      .where(eq(memberPermission.businessId, 'biz-moc-mac'));
    const grantedTo = (memberId: string) =>
      grants
        .filter(grant => grant.memberId === memberId)
        .map(grant => grant.moduleCode)
        .sort();

    expect(grantedTo('member-minh')).toEqual([
      'inventory',
      'overview',
      'sales',
      'supplier',
    ]);
    expect(grantedTo('member-ha')).toEqual([
      'finance',
      'marketing',
      'overview',
      'sales',
    ]);
    expect(grantedTo('member-son')).toEqual(['reports', 'sales']);
    // An Admin's access comes from the role, so an Admin has no grant rows.
    expect(grantedTo('member-thu-lan')).toEqual([]);
    expect(grants.every(grant => grant.levelCode === 'view')).toBe(true);
  });

  it('should create three shops for Mộc Mạc and none for Sắc Việt Decor', async () => {
    const shops = await testDb.db.select().from(shop);

    expect(shops.map(row => row.businessId).sort()).toEqual([
      'biz-moc-mac',
      'biz-moc-mac',
      'biz-moc-mac',
    ]);
    expect(shops.map(row => row.name).sort()).toEqual([
      'Mộc Mạc Gốm',
      'Mộc Mạc Official',
      'Mộc Mạc Shopee',
    ]);
  });

  it('should add nothing when run a second time', async () => {
    const before = {
      users: await countRows(user),
      members: await countRows(member),
      grants: (await testDb.db.select().from(memberPermission)).length,
      shops: (await testDb.db.select().from(shop)).length,
      organizations: (await testDb.db.select().from(organization)).length,
    };

    await seedSampleData(testDb.db, 'development');

    expect({
      users: await countRows(user),
      members: await countRows(member),
      grants: (await testDb.db.select().from(memberPermission)).length,
      shops: (await testDb.db.select().from(shop)).length,
      organizations: (await testDb.db.select().from(organization)).length,
    }).toEqual(before);
  });

  it.each([undefined, 'production', 'staging'])(
    'should refuse to run when NODE_ENV is %s',
    async nodeEnv => {
      await expect(seedSampleData(testDb.db, nodeEnv)).rejects.toThrow(
        /development or test/,
      );
    },
  );
});
