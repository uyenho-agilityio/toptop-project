// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { product } from '../database/tables';
import { hasSerialProductsFor } from '../serials';

// The serial box shows only when the Business has a product that tracks serials (T-136).
// The check reads the caller's Business only.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
});

// A product of the given Business with the given tracking mode.
const seedProduct = (scope: typeof adminA, trackingMode: string) =>
  withBusiness(testDb.db, scope, ({ tx, businessId }) =>
    tx.insert(product).values({ businessId, name: 'Product', trackingMode }),
  );

describe('hasSerialProductsFor', () => {
  it('should report no serial products when the Business has none', async () => {
    await seedProduct(adminA, 'quantity');
    await seedProduct(adminA, 'lot');

    const has = await hasSerialProductsFor(testDb.db, adminA);

    expect(has).toBe(false);
  });

  it('should report a serial product when the Business has one', async () => {
    await seedProduct(adminA, 'quantity');
    await seedProduct(adminA, 'serial');

    const has = await hasSerialProductsFor(testDb.db, adminA);

    expect(has).toBe(true);
  });

  it('should not count a serial product of another Business', async () => {
    await seedProduct(adminB, 'serial');

    const has = await hasSerialProductsFor(testDb.db, adminA);

    expect(has).toBe(false);
  });
});
