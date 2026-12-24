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
  threshold,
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

  it('should flag a platform fee over the split rate, with both split lines summed', async () => {
    // Shopee split rates: platform 10% and transaction 2% of 1,000,000 = 100,000 and 20,000.
    // The settlement charged 130,000 platform and 20,000 transaction: 30,000 over, more than 2 points.
    const SHOP_SPLIT = '00000000-0000-4000-8000-0000000000a3';
    const ORDER_SPLIT = '00000000-0000-4000-8000-0000000000b6';
    await testDb.client.exec('reset role');
    await testDb.db.insert(shop).values({
      id: SHOP_SPLIT,
      businessId: 'biz-a',
      name: 'Shop Split',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(costSetting).values({
      businessId: 'biz-a',
      platform: 'shopee',
      splitPlatformFeeRate: 0.1,
      splitTransactionFeeRate: 0.02,
      splitTransactionFeeFixed: 0,
      splitOtherFeeRate: 0,
    });
    await testDb.db.insert(salesOrder).values({
      id: ORDER_SPLIT,
      businessId: 'biz-a',
      shopId: SHOP_SPLIT,
      platformOrderId: 'ORD-SPLIT-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: ORDER_SPLIT,
      lineNo: 1,
      sku: 'SKU-SPLIT-1',
      unitPrice: 1_000_000,
      quantity: 1,
      discount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(settlementLine).values({
      businessId: 'biz-a',
      shopId: SHOP_SPLIT,
      settlementId: 'S-3',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-SPLIT-1',
      platformFee: -130_000,
      transactionFee: -20_000,
      shippingFee: 0,
      netAmount: 850_000,
      sourceCode: 'manual_entry',
    });
    await testDb.actAsApp();

    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows).toContainEqual({
      platformOrderId: 'ORD-SPLIT-1',
      platform: 'shopee',
      check: 'fee',
      expected: 120_000,
      actual: 150_000,
      difference: 30_000,
      topLine: 'platform',
      weightKg: null,
    });
  });

  it('should skip an order with a blank fee cell instead of reading it as 0', async () => {
    const SHOP_BLANK = '00000000-0000-4000-8000-0000000000a4';
    const ORDER_BLANK = '00000000-0000-4000-8000-0000000000b7';
    await testDb.client.exec('reset role');
    await testDb.db.insert(shop).values({
      id: SHOP_BLANK,
      businessId: 'biz-a',
      name: 'Shop Blank',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(salesOrder).values({
      id: ORDER_BLANK,
      businessId: 'biz-a',
      shopId: SHOP_BLANK,
      platformOrderId: 'ORD-BLANK-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: ORDER_BLANK,
      lineNo: 1,
      sku: 'SKU-BLANK-1',
      unitPrice: 1_000_000,
      quantity: 1,
      discount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(settlementLine).values({
      businessId: 'biz-a',
      shopId: SHOP_BLANK,
      settlementId: 'S-4',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-BLANK-1',
      platformFee: null,
      transactionFee: 0,
      shippingFee: 0,
      netAmount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.actAsApp();

    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-BLANK-1',
    );
    expect(page.unavailable).toBe(0);
  });

  it('should not check the fee when the shipping cell is blank', async () => {
    // The platform column includes the shipping part; with a blank shipping cell the part is
    // unknown, so the platform fee cannot be compared (T-144 review).
    const SHOP_NOSHIP = '00000000-0000-4000-8000-0000000000a5';
    const ORDER_NOSHIP = '00000000-0000-4000-8000-0000000000ba';
    await testDb.client.exec('reset role');
    await testDb.db.insert(shop).values({
      id: SHOP_NOSHIP,
      businessId: 'biz-a',
      name: 'Shop Blank Shipping',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(salesOrder).values({
      id: ORDER_NOSHIP,
      businessId: 'biz-a',
      shopId: SHOP_NOSHIP,
      platformOrderId: 'ORD-NOSHIP-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: ORDER_NOSHIP,
      lineNo: 1,
      sku: 'SKU-NOSHIP-1',
      unitPrice: 1_000_000,
      quantity: 1,
      discount: 0,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(settlementLine).values({
      businessId: 'biz-a',
      shopId: SHOP_NOSHIP,
      settlementId: 'S-6',
      settledDate: '2026-11-20',
      settlementStatus: 'settled',
      platformOrderId: 'ORD-NOSHIP-1',
      platformFee: -260_000,
      transactionFee: 0,
      shippingFee: null,
      netAmount: 740_000,
      sourceCode: 'manual_entry',
    });
    await testDb.actAsApp();

    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-NOSHIP-1',
    );
  });

  it('should not check a returned or cancelled order', async () => {
    const ORDER_RETURN = '00000000-0000-4000-8000-0000000000b8';
    const ORDER_CANCEL = '00000000-0000-4000-8000-0000000000b9';
    await testDb.client.exec('reset role');
    await testDb.db.insert(salesOrder).values([
      {
        id: ORDER_RETURN,
        businessId: 'biz-a',
        shopId: SHOP,
        platformOrderId: 'ORD-RETURN-1',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'completed',
        outcome: 'return_refund',
        sourceCode: 'manual_entry',
      },
      {
        id: ORDER_CANCEL,
        businessId: 'biz-a',
        shopId: SHOP,
        platformOrderId: 'ORD-CANCEL-1',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'cancelled',
        outcome: 'valid',
        sourceCode: 'manual_entry',
      },
    ]);
    await testDb.db.insert(orderLine).values([
      {
        businessId: 'biz-a',
        salesOrderId: ORDER_RETURN,
        lineNo: 1,
        sku: 'SKU-RETURN-1',
        unitPrice: 1_000_000,
        quantity: 1,
        discount: 0,
        sourceCode: 'manual_entry',
      },
      {
        businessId: 'biz-a',
        salesOrderId: ORDER_CANCEL,
        lineNo: 1,
        sku: 'SKU-CANCEL-1',
        unitPrice: 1_000_000,
        quantity: 1,
        discount: 0,
        sourceCode: 'manual_entry',
      },
    ]);
    // Both would be flagged (fee 400,000 on 1,000,000) if they were checked.
    await testDb.db.insert(settlementLine).values([
      {
        businessId: 'biz-a',
        shopId: SHOP,
        settlementId: 'S-5',
        settledDate: '2026-11-20',
        settlementStatus: 'settled',
        platformOrderId: 'ORD-RETURN-1',
        platformFee: -400_000,
        transactionFee: 0,
        shippingFee: 0,
        netAmount: -400_000,
        sourceCode: 'manual_entry',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP,
        settlementId: 'S-5',
        settledDate: '2026-11-20',
        settlementStatus: 'settled',
        platformOrderId: 'ORD-CANCEL-1',
        platformFee: -400_000,
        transactionFee: 0,
        shippingFee: 0,
        netAmount: -400_000,
        sourceCode: 'manual_entry',
      },
    ]);
    await testDb.actAsApp();

    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-RETURN-1',
    );
    expect(page.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-CANCEL-1',
    );
  });

  it('should use the saved tolerance of the Business when it is set', async () => {
    // Saved tolerance 50 points: the 4-point fee difference of ORD-FEE-1 is no longer flagged.
    await testDb.client.exec('reset role');
    await testDb.db.insert(threshold).values({
      businessId: 'biz-a',
      feeTolerancePoints: 0.5,
      feeToleranceVnd: 5_000,
    });
    await testDb.actAsApp();

    const page = await loadFeeCheck(testDb.db, scopeAdmin, RANGE, PAGING);

    expect(page.rows.map(row => row.platformOrderId)).not.toContain(
      'ORD-FEE-1',
    );
    expect(page.rows.map(row => row.platformOrderId)).toContain('ORD-SHIP-1');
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
