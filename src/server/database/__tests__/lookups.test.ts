// @vitest-environment node
import { asc } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_MODULES,
  RECORD_SOURCE_CODES,
  USER_HIDDEN_MODULES,
} from '@/constants';
import { createTestDb, type TestDb } from './test-db';
import {
  appModule,
  permissionLevel,
  platform,
  recordSource,
  sellerType,
} from '../tables';

let testDb: TestDb;

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await testDb.actAsApp();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

describe('lookup lists filled by the migrations', () => {
  it('should have the seller types, Company not yet', async () => {
    const rows = await testDb.db
      .select()
      .from(sellerType)
      .orderBy(asc(sellerType.sortOrder));

    expect(rows.map(row => row.code)).toEqual([
      'individual',
      'household_business',
    ]);
  });

  it('should have the platforms', async () => {
    const rows = await testDb.db
      .select()
      .from(platform)
      .orderBy(asc(platform.sortOrder));

    expect(rows.map(row => row.code)).toEqual(['tiktok_shop', 'shopee']);
  });

  it('should have the record sources, the same as the shared code list', async () => {
    const rows = await testDb.db.select().from(recordSource);

    expect(rows.map(row => row.code).sort()).toEqual([
      'import_file',
      'manual_entry',
      'platform_api',
    ]);
    expect(rows.map(row => row.code).sort()).toEqual(
      [...RECORD_SOURCE_CODES].sort(),
    );
  });

  it('should have the modules in menu order, the same as the shared module list', async () => {
    const rows = await testDb.db
      .select()
      .from(appModule)
      .orderBy(asc(appModule.sortOrder));

    expect(rows.map(row => row.code)).toEqual([
      'overview',
      'sales',
      'marketing',
      'inventory',
      'supplier',
      'finance',
      'tax',
      'reports',
    ]);
    expect(rows.map(row => row.code)).toEqual([...APP_MODULES]);
    expect(
      rows.filter(row => !row.grantableToUser).map(row => row.code),
    ).toEqual(['tax']);
    expect(
      rows.filter(row => !row.grantableToUser).map(row => row.code),
    ).toEqual([...USER_HIDDEN_MODULES]);
  });

  it('should have the View permission level only', async () => {
    const rows = await testDb.db.select().from(permissionLevel);

    expect(rows.map(row => row.code)).toEqual(['view']);
  });

  it('should be read-only for the app role', async () => {
    await expect(
      testDb.db.insert(platform).values({ code: 'lazada', sortOrder: 3 }),
    ).rejects.toThrow();
  });
});
