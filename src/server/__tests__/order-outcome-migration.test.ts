// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { classifyOrderOutcome, classifyPaymentMethod } from '@/utils';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';

// The backfill in migrations/0041_t139_order_outcome.sql must give every order the same
// outcome and payment method as the classifier in src/utils/order-outcome.ts
// (spec m4-sales.md, Q-OUT-1 and Q-OUT-6). Each fixture row is an order with its first
// line's raw values, or a manual order with no raw. Fake data only.

type Fixture = {
  name: string;
  status: string;
  raw?: Record<string, string>;
};

const SHIPPED = '2026-11-02 10:00:00';

const FIXTURES: Fixture[] = [
  {
    name: 'buyer cancel before shipping',
    status: 'cancelled',
    raw: {
      'Order Status': 'Đã hủy',
      'Cancelation/Return Type': 'Cancel',
      'Cancel By': 'User',
      'Cancel Reason': 'Không còn nhu cầu',
      'Shipped Time': '\t',
      'Payment Method': 'Thanh toán khi giao hàng',
    },
  },
  {
    name: 'seller cancel before shipping',
    status: 'cancelled',
    raw: {
      'Cancelation/Return Type': 'Cancel',
      'Cancel By': 'Seller',
      'Cancel Reason': 'Hết hàng',
      'Shipped Time': '\t',
      'Payment Method': 'VNPAY',
    },
  },
  {
    name: 'failed delivery, system cancel after shipping',
    status: 'cancelled',
    raw: {
      'Cancelation/Return Type': 'Cancel',
      'Cancel By': 'System',
      'Cancel Reason': 'Giao gói hàng thất bại',
      'Shipped Time': SHIPPED,
      'Payment Method': 'Thanh toán khi giao hàng',
    },
  },
  {
    name: 'system cancel for late payment',
    status: 'cancelled',
    raw: {
      'Cancelation/Return Type': 'Cancel',
      'Cancel By': 'System',
      'Cancel Reason': 'Khách hàng trễ hạn thanh toán',
      'Shipped Time': '\t',
      'Payment Method': 'Ví điện tử MoMo',
    },
  },
  {
    name: 'system cancel with another reason',
    status: 'cancelled',
    raw: {
      'Cancelation/Return Type': 'Cancel',
      'Cancel By': 'System',
      'Cancel Reason': 'Lý do khác',
      'Shipped Time': '\t',
      'Payment Method': 'VNPAY',
    },
  },
  {
    name: 'return and refund after delivery',
    status: 'completed',
    raw: {
      'Cancelation/Return Type': 'Return/Refund',
      'Cancel By': '\t',
      'Shipped Time': SHIPPED,
      'Payment Method': 'Thanh toán khi giao hàng',
    },
  },
  {
    name: 'completed order, blank payment',
    status: 'completed',
    raw: {
      'Cancelation/Return Type': '\t',
      'Shipped Time': SHIPPED,
      'Payment Method': '',
    },
  },
  {
    name: 'manual cancelled order with no raw',
    status: 'cancelled',
  },
  {
    name: 'manual completed order with no raw',
    status: 'completed',
  },
];

let testDb: TestDb;

// Reads the backfill block between the markers in the migration file, so the test runs the
// SQL that ships, not a copy of it.
const backfillSql = () => {
  const file = readFileSync(
    resolve(process.cwd(), 'migrations/0041_t139_order_outcome.sql'),
    'utf8',
  );
  const start = file.indexOf('-- backfill: start');
  const end = file.indexOf('-- backfill: end');
  return file.slice(start, end);
};

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate sales_order, order_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
});

describe('order outcome backfill', () => {
  it('should give every fixture order the outcome and payment of the classifier', async () => {
    const shopA = (await testDb.db.select().from(shop)).find(
      s => s.businessId === 'biz-a',
    )!.id;

    const orderIds: string[] = [];
    for (const [index, fixture] of FIXTURES.entries()) {
      const [order] = await testDb.db
        .insert(salesOrder)
        .values({
          businessId: 'biz-a',
          shopId: shopA,
          platformOrderId: `FAKE-OUT-${index}`,
          orderTime: new Date('2026-12-01T02:00:00Z'),
          status: fixture.status,
          sourceCode: 'import_file',
          outcome: 'unclassified',
        })
        .returning({ id: salesOrder.id });
      orderIds.push(order.id);
      if (fixture.raw) {
        await testDb.db.insert(orderLine).values({
          businessId: 'biz-a',
          salesOrderId: order.id,
          lineNo: 1,
          sku: `FAKE-SKU-${index}`,
          quantity: 1,
          unitPrice: 100000,
          sourceCode: 'import_file',
          raw: fixture.raw,
        });
      }
    }

    // Run as the owner, as the migration does.
    await testDb.client.exec(backfillSql());

    for (const [index, fixture] of FIXTURES.entries()) {
      const [stored] = await testDb.db
        .select()
        .from(salesOrder)
        .where(eq(salesOrder.id, orderIds[index]));
      const raw = fixture.raw ?? {};
      const expectedOutcome = classifyOrderOutcome({
        status: fixture.status,
        cancelReturnType: raw['Cancelation/Return Type'] ?? '',
        cancelBy: raw['Cancel By'] ?? '',
        cancelReason: raw['Cancel Reason'] ?? '',
        shippedTime: raw['Shipped Time'] ?? '',
      });
      const expectedPayment = fixture.raw
        ? classifyPaymentMethod(raw['Payment Method'] ?? '')
        : null;

      expect(stored.outcome, fixture.name).toBe(expectedOutcome);
      expect(stored.paymentMethod, fixture.name).toBe(expectedPayment);
    }
  });
});
