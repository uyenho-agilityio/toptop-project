// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  costSetting,
  member,
  orderLine,
  salesOrder,
  settlementLine,
  shop,
  user,
} from '../database/tables';
import { FeeCheckForbiddenError, loadFeeCheck } from '../fee-check';

// The fee check (T-144, spec m4-finance Q-FEE-1 to Q-FEE-3). Fake data only; expected numbers
// are worked out by hand. Rates: total fee 20% of the order value, shipping 20,000 VND per order.
// Settlement fees are signed (negative when charged). The platform fee column includes the seller
// shipping fee (Q7), so the actual platform fee is the column less the shipping part.

const ORDER_IDS: Record<string, string> = {
  'ORD-FEE-1': '00000000-0000-4000-8000-0000000000b1',
  'ORD-SHIP-1': '00000000-0000-4000-8000-0000000000b2',
  'ORD-UNSET-1': '00000000-0000-4000-8000-0000000000b3',
  'ORD-FAIL-1': '00000000-0000-4000-8000-0000000000b4',
};
const SHOP = '00000000-0000-4000-8000-0000000000a1';
const RANGE = { from: '2026-11-10', to: '2026-11-16' };
const PAGING = { page: 1, pageSize: 20 };
const scopeAdmin = { businessId: 'biz-a', userId: 'user-a' };
const scopeUser = { businessId: 'biz-a', userId: 'user-u' };

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

const orderOf = (
  platformOrderId: string,
  value: number,
  outcome = 'valid',
) => ({
  id: ORDER_IDS[platformOrderId],
  businessId: 'biz-a',
  shopId: SHOP,
  platformOrderId,
  orderTime: new Date('2026-11-12T10:00:00+07:00'),
  status: 'completed',
  outcome,
  sourceCode: 'manual_entry',
  value,
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member, session, shop, organization, "user", sales_order, order_line, settlement_line, cost_setting cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-u',
    name: 'Plain User',
    email: 'user@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-u',
    organizationId: 'biz-a',
    userId: 'user-u',
    role: 'user',
  });
  await testDb.db.insert(shop).values({
    id: SHOP,
    businessId: 'biz-a',
    name: 'Shop TikTok',
    platformCode: 'tiktok_shop',
    sourceCode: 'manual_entry',
  });
  await testDb.db.insert(costSetting).values({
    businessId: 'biz-a',
    platform: 'tiktok_shop',
    totalRate: 0.2,
    shippingPerOrder: 20_000,
  });

  const orders = [
    orderOf('ORD-FEE-1', 1_000_000),
    orderOf('ORD-SHIP-1', 500_000),
    orderOf('ORD-UNSET-1', 1_000_000),
    orderOf('ORD-FAIL-1', 1_000_000, 'failed_delivery'),
  ];
  await testDb.db.insert(salesOrder).values(orders);
  await testDb.db.insert(orderLine).values(
    orders.map(order => ({
      businessId: 'biz-a',
      salesOrderId: order.id,
      lineNo: 1,
      sku: `SKU-${order.platformOrderId}`,
      unitPrice: order.value,
      quantity: 1,
      discount: 0,
      sourceCode: 'manual_entry',
    })),
  );
  await testDb.db.insert(settlementLine).values([
    // Platform column includes shipping: 240,000 platform + 20,000 shipping = 260,000.
    {
      businessId: 'biz-a',
      shopId: SHOP,
      settlementId: 'S-1',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-FEE-1',
      platformFee: -260_000,
      transactionFee: 0,
      shippingFee: -20_000,
      netAmount: 720_000,
      sourceCode: 'manual_entry',
    },
    // 100,000 platform + 32,000 shipping charged: the shipping part is 12,000 over the rate.
    {
      businessId: 'biz-a',
      shopId: SHOP,
      settlementId: 'S-1',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-SHIP-1',
      raw: { 'Trọng lượng kiện hàng được tính phí': '1.5' },
      platformFee: -132_000,
      transactionFee: 0,
      shippingFee: -32_000,
      netAmount: 368_000,
      sourceCode: 'manual_entry',
    },
    // Not settled yet: an unsettled row is never checked.
    {
      businessId: 'biz-a',
      shopId: SHOP,
      platformOrderId: 'ORD-UNSET-1',
      settlementStatus: 'unsettled',
      platformFee: -900_000,
      transactionFee: 0,
      shippingFee: 0,
      netAmount: 100_000,
      sourceCode: 'manual_entry',
    },
    // A failed delivery is excluded even when it is settled.
    {
      businessId: 'biz-a',
      shopId: SHOP,
      settlementId: 'S-1',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-FAIL-1',
      platformFee: -900_000,
      transactionFee: 0,
      shippingFee: 0,
      netAmount: -900_000,
      sourceCode: 'manual_entry',
    },
  ]);
  await testDb.actAsApp();
});

describe('loadFeeCheck', () => {
  it('should flag the fee difference and the shipping excess, and skip unsettled and failed orders', async () => {
    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows).toEqual([
      {
        platformOrderId: 'ORD-FEE-1',
        platform: 'tiktok_shop',
        check: 'fee',
        expected: 200_000,
        actual: 240_000,
        difference: 40_000,
        topLine: 'platform',
        weightKg: null,
      },
      {
        platformOrderId: 'ORD-SHIP-1',
        platform: 'tiktok_shop',
        check: 'shipping',
        expected: 20_000,
        actual: 32_000,
        difference: 12_000,
        topLine: 'shipping',
        weightKg: 1.5,
      },
    ]);
  });

  it('should flag a shipping excess when only the shipping rate is set', async () => {
    // Shopee has a shipping rate but no fee rate: the fee check is not available, the shipping
    // check still runs on its own rate (T-144 review).
    const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000a2';
    const ORDER_SHOPEE = '00000000-0000-4000-8000-0000000000b5';
    await testDb.client.exec('reset role');
    await testDb.db.insert(shop).values({
      id: SHOP_SHOPEE,
      businessId: 'biz-a',
      name: 'Shop Shopee',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(costSetting).values({
      businessId: 'biz-a',
      platform: 'shopee',
      shippingPerOrder: 20_000,
    });
    await testDb.db.insert(salesOrder).values({
      id: ORDER_SHOPEE,
      businessId: 'biz-a',
      shopId: SHOP_SHOPEE,
      platformOrderId: 'ORD-SHOPEE-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: ORDER_SHOPEE,
      lineNo: 1,
      sku: 'SKU-SHOPEE-1',
      unitPrice: 500_000,
      quantity: 1,
      discount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(settlementLine).values({
      businessId: 'biz-a',
      shopId: SHOP_SHOPEE,
      settlementId: 'S-2',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-SHOPEE-1',
      platformFee: -100_000,
      transactionFee: 0,
      shippingFee: -32_000,
      netAmount: 368_000,
      sourceCode: 'manual_entry',
    });

    await testDb.actAsApp();
    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.unavailable).toBe(1);
    expect(page.rows).toContainEqual({
      platformOrderId: 'ORD-SHOPEE-1',
      platform: 'shopee',
      check: 'shipping',
      expected: 20_000,
      actual: 32_000,
      difference: 12_000,
      topLine: 'shipping',
      weightKg: null,
    });
  });

  it('should refuse a person who is not an Admin', async () => {
    await expect(
      loadFeeCheck(testDb.db, scopeUser, RANGE, PAGING),
    ).rejects.toThrow(FeeCheckForbiddenError);
  });
});

describe('loadFeeCheck across Businesses', () => {
  it('should not return the flagged orders of another Business', async () => {
    const SHOP_B = '00000000-0000-4000-8000-0000000000c1';
    const ORDER_B = '00000000-0000-4000-8000-0000000000c2';
    await testDb.client.exec('reset role');
    await testDb.db.insert(shop).values({
      id: SHOP_B,
      businessId: 'biz-b',
      name: 'Shop B',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(costSetting).values({
      businessId: 'biz-b',
      platform: 'tiktok_shop',
      totalRate: 0.2,
      shippingPerOrder: 20_000,
    });
    await testDb.db.insert(salesOrder).values({
      id: ORDER_B,
      businessId: 'biz-b',
      shopId: SHOP_B,
      platformOrderId: 'ORD-B-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-b',
      salesOrderId: ORDER_B,
      lineNo: 1,
      sku: 'SKU-B',
      quantity: 1,
      unitPrice: 1_000_000,
      discount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(settlementLine).values({
      businessId: 'biz-b',
      shopId: SHOP_B,
      settlementId: 'S-B',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-B-1',
      platformFee: -300_000,
      transactionFee: 0,
      shippingFee: -20_000,
      netAmount: 680_000,
      sourceCode: 'manual_entry',
    });
    await testDb.actAsApp();

    const adminA = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);
    const adminB = await loadFeeCheck(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      RANGE,
      PAGING,
    );

    expect(adminA.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-B-1',
    );
    expect(adminB.rows.map(row => row.platformOrderId)).toEqual(['ORD-B-1']);
  });
});
