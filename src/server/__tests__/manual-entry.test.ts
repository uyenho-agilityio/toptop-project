// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MANUAL_ENTRY_SOURCE_CODE } from '@/constants';
import { manualEntryInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  adSpend,
  dataChangeLog,
  member,
  orderLine,
  salesOrder,
  settlementLine,
  shop,
  user,
} from '../database/tables';
import { createManualEntry } from '../manual-entry';
import { listing, listingComponent, product, sku } from '../database/tables';

// Manual entry (T-40, spec m2-import-entry, Q-MAN-1, Q-DUP-1, Q-LOG-1). Every
// test runs as the app role, so RLS is in force, as in production.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const memberC = { businessId: 'biz-a', userId: 'user-c' };

let shopA = '';
let shopAInactive = '';
let shopB = '';

const orderText = (overrides: Record<string, unknown> = {}) => ({
  recordType: 'order' as const,
  shopId: shopA,
  entry: {
    platformOrderId: '580123',
    orderTime: '2026-12-02 10:30',
    status: 'completed',
    buyerNote: '',
    lines: [
      {
        sku: 'AO-01',
        productName: 'Ao so mi',
        quantity: '2',
        unitPrice: '150.000',
        discount: '10.000',
      },
    ],
    ...overrides,
  },
});

const adSpendText = () => ({
  recordType: 'ad_spend' as const,
  shopId: shopA,
  entry: {
    spendDate: '2026-12-02',
    campaignId: 'C-77',
    campaignName: 'Flash sale',
    spend: '1.200.000',
    impressions: '',
    clicks: '340',
    attributedRevenue: '',
  },
});

const settlementText = () => ({
  recordType: 'settlement_line' as const,
  shopId: shopA,
  entry: {
    settlementId: 'ST-2026-48',
    settledDate: '2026-12-05',
    platformOrderId: '580123',
    lineReference: '',
    grossAmount: '300.000',
    platformFee: '-15.000',
    transactionFee: '',
    shippingFee: '',
    adjustments: '',
    withheldTax: '',
    netAmount: '285.000',
  },
});

// Parses the text the way the route does, then calls the service.
const save = (scope: typeof adminA, text: unknown) =>
  createManualEntry(testDb.db, scope, manualEntryInputSchema.parse(text));

const rowsOf = <T>(
  run: (
    tx: Parameters<Parameters<typeof withBusiness>[2]>[0]['tx'],
  ) => Promise<T>,
  scope = adminA,
) => withBusiness(testDb.db, scope, ({ tx }) => run(tx));

const logEntries = () => rowsOf(tx => tx.select().from(dataChangeLog), adminA);

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate settlement_line, ad_spend, order_line, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  shopAInactive = shops.find(row => row.name === 'A Shopee')!.id;
  shopB = shops.find(row => row.name === 'B TikTok')!.id;
  await testDb.client.exec(
    `update shop set status = 'inactive' where id = '${shopAInactive}';`,
  );
  await testDb.actAsApp();
});

describe('createManualEntry: saving records', () => {
  it('should save an order with its lines, source manual_entry', async () => {
    const saved = await save(adminA, orderText());

    const [order] = await rowsOf(tx => tx.select().from(salesOrder));
    expect(order).toMatchObject({
      id: saved.id,
      shopId: shopA,
      platformOrderId: '580123',
      status: 'completed',
      sourceCode: 'manual_entry',
    });
    expect(order.orderTime.toISOString()).toBe('2026-12-02T03:30:00.000Z');

    const lines = await rowsOf(tx => tx.select().from(orderLine));
    expect(lines).toEqual([
      expect.objectContaining({
        salesOrderId: saved.id,
        lineNo: 1,
        sku: 'AO-01',
        productName: 'Ao so mi',
        quantity: 2,
        unitPrice: 150000,
        discount: 10000,
        sourceCode: 'manual_entry',
      }),
    ]);
  });

  it('should save an ad spend line with source manual_entry', async () => {
    await save(adminA, adSpendText());

    const [spend] = await rowsOf(tx => tx.select().from(adSpend));
    expect(spend).toMatchObject({
      shopId: shopA,
      spendDate: '2026-12-02',
      campaignId: 'C-77',
      campaignName: 'Flash sale',
      spend: 1200000,
      clicks: 340,
      impressions: null,
      sourceCode: 'manual_entry',
    });
  });

  it('should save a settlement line with source manual_entry', async () => {
    await save(adminA, settlementText());

    const [line] = await rowsOf(tx => tx.select().from(settlementLine));
    expect(line).toMatchObject({
      shopId: shopA,
      settlementId: 'ST-2026-48',
      platformOrderId: '580123',
      platformFee: -15000,
      netAmount: 285000,
      sourceCode: 'manual_entry',
    });
  });
});

describe('createManualEntry: platform links (O1)', () => {
  const seedItem = (code: string) =>
    withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: `Item ${code}` })
        .returning({ id: product.id });
      const [item] = await tx
        .insert(sku)
        .values({
          businessId,
          productId: created.id,
          code,
          unit: 'cai',
          status: 'active',
        })
        .returning({ id: sku.id });
      return item.id;
    });

  it('should link a hand-entered line to the one item whose code it names, with the line quantity', async () => {
    const itemId = await seedItem('AO-01');

    await save(adminA, orderText());

    const [link] = await rowsOf(tx =>
      tx
        .select({ id: listing.id, status: listing.status })
        .from(listing)
        .where(eq(listing.platformSkuId, 'AO-01')),
    );
    expect(link.status).toBe('linked');
    const lines = await rowsOf(tx =>
      tx
        .select({
          skuId: listingComponent.skuId,
          quantity: listingComponent.quantity,
        })
        .from(listingComponent)
        .where(eq(listingComponent.listingId, link.id)),
    );
    expect(lines).toEqual([{ skuId: itemId, quantity: 2 }]);
  });

  it('should keep a hand-entered line pending under the typed code when no item has that code', async () => {
    await save(
      adminA,
      orderText({
        lines: [
          {
            sku: 'LAMP-9',
            productName: 'Den ban',
            quantity: '1',
            unitPrice: '90.000',
            discount: '',
          },
        ],
      }),
    );

    const [pending] = await rowsOf(tx =>
      tx
        .select({ status: listing.status, name: listing.name })
        .from(listing)
        .where(eq(listing.platformSkuId, 'LAMP-9')),
    );
    expect(pending).toEqual({ status: 'pending', name: 'Den ban' });
  });

  it('should not create a second listing when the same typed code is entered again', async () => {
    await save(
      adminA,
      orderText({
        lines: [
          {
            sku: 'LAMP-9',
            productName: 'Den ban',
            quantity: '1',
            unitPrice: '90.000',
            discount: '',
          },
        ],
      }),
    );
    await save(
      adminA,
      orderText({
        platformOrderId: '580124',
        lines: [
          {
            sku: 'LAMP-9',
            productName: 'Den ban',
            quantity: '1',
            unitPrice: '90.000',
            discount: '',
          },
        ],
      }),
    );

    const rows = await rowsOf(tx =>
      tx
        .select({ id: listing.id })
        .from(listing)
        .where(eq(listing.platformSkuId, 'LAMP-9')),
    );
    expect(rows).toHaveLength(1);
  });
});

describe('createManualEntry: change log (Q-LOG-1)', () => {
  it('should write one change-log entry for the saved order, in the same transaction', async () => {
    const saved = await save(adminA, orderText());

    const entries = await logEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: 'manual_entry.created',
      recordType: 'manual_entry',
      recordId: saved.id,
      actorUserId: 'user-a',
      before: null,
      after: expect.objectContaining({
        shopId: shopA,
        platformOrderId: '580123',
        type: 'order',
      }),
    });
  });

  it('should write no record when the change-log write fails, and roll the record back', async () => {
    await testDb.client.exec(`
      reset role;
      create function fail_log() returns trigger language plpgsql as $$
      begin raise exception 'change log is down'; end $$;
      create trigger fail_log before insert on data_change_log
        for each row execute function fail_log();
      set role toptop_app;
    `);

    try {
      await expect(save(adminA, orderText())).rejects.toThrow(
        'insert into "data_change_log"',
      );
    } finally {
      await testDb.client.exec(`
        reset role;
        drop trigger fail_log on data_change_log;
        drop function fail_log();
        set role toptop_app;
      `);
    }

    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(0);
    expect(await rowsOf(tx => tx.select().from(orderLine))).toHaveLength(0);
  });
});

describe('createManualEntry: refusals', () => {
  it('should refuse an order id that already exists, and write nothing new (409)', async () => {
    await save(adminA, orderText());

    await expect(save(adminA, orderText())).rejects.toMatchObject({
      status: 409,
      message: 'This order already exists',
    });
    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(1);
    expect(await logEntries()).toHaveLength(1);
  });

  it('should refuse an ad spend line with a stored key (shop, date, campaign id) (409)', async () => {
    await save(adminA, adSpendText());

    await expect(save(adminA, adSpendText())).rejects.toMatchObject({
      status: 409,
      message: 'This ad spend line already exists',
    });
    expect(await rowsOf(tx => tx.select().from(adSpend))).toHaveLength(1);
  });

  it('should refuse a settlement line with a stored key (409)', async () => {
    await save(adminA, settlementText());

    await expect(save(adminA, settlementText())).rejects.toMatchObject({
      status: 409,
      message: 'This settlement line already exists',
    });
  });

  it('should refuse a shop that is inactive (422)', async () => {
    await expect(
      save(adminA, { ...orderText(), shopId: shopAInactive }),
    ).rejects.toMatchObject({ status: 422, message: 'This shop is inactive' });
    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(0);
  });

  it('should refuse a User with 403 and write nothing', async () => {
    await expect(save(memberC, orderText())).rejects.toMatchObject({
      status: 403,
    });
    expect(
      await rowsOf(tx => tx.select().from(salesOrder), memberC),
    ).toHaveLength(0);
    expect(await logEntries()).toHaveLength(0);
  });

  it('should refuse a shop of another Business as not found, and write nothing', async () => {
    await expect(
      save(adminA, { ...orderText(), shopId: shopB }),
    ).rejects.toMatchObject({ status: 404, message: 'Shop not found' });
    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(0);
  });
});

describe('createManualEntry: tenant isolation (Q-FND-2)', () => {
  it("should keep Business A's records out of Business B's reads", async () => {
    await save(adminA, orderText());

    expect(
      await rowsOf(tx => tx.select().from(salesOrder), adminB),
    ).toHaveLength(0);
    expect(
      await rowsOf(tx => tx.select().from(dataChangeLog), adminB),
    ).toHaveLength(0);
  });

  it("should not let Business B's Admin save under Business A's shop", async () => {
    await expect(
      save(adminB, { ...orderText(), shopId: shopA }),
    ).rejects.toMatchObject({ status: 404 });
    expect(
      await rowsOf(tx => tx.select().from(salesOrder), adminA),
    ).toHaveLength(0);
  });
});

describe('manual entry tables: row-level security (Q-FND-2)', () => {
  const saveAll = async () => {
    await save(adminA, orderText());
    await save(adminA, adSpendText());
    await save(adminA, settlementText());
  };

  it("should keep Business A's order lines, ad spend and settlement lines out of Business B's reads", async () => {
    await saveAll();

    expect(
      await rowsOf(tx => tx.select().from(orderLine), adminA),
    ).toHaveLength(1);
    expect(await rowsOf(tx => tx.select().from(adSpend), adminA)).toHaveLength(
      1,
    );
    expect(
      await rowsOf(tx => tx.select().from(settlementLine), adminA),
    ).toHaveLength(1);
    expect(
      await rowsOf(tx => tx.select().from(orderLine), adminB),
    ).toHaveLength(0);
    expect(await rowsOf(tx => tx.select().from(adSpend), adminB)).toHaveLength(
      0,
    );
    expect(
      await rowsOf(tx => tx.select().from(settlementLine), adminB),
    ).toHaveLength(0);
  });

  it('should return no row of these tables with no Business context', async () => {
    await saveAll();

    expect(await testDb.db.select().from(orderLine)).toEqual([]);
    expect(await testDb.db.select().from(adSpend)).toEqual([]);
    expect(await testDb.db.select().from(settlementLine)).toEqual([]);
  });

  it("should refuse an order line written under Business A's name by Business B", async () => {
    await saveAll();
    const [order] = await rowsOf(tx => tx.select().from(salesOrder), adminA);

    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(orderLine).values({
          businessId: 'biz-a',
          salesOrderId: order.id,
          lineNo: 9,
          sku: 'X-9',
          quantity: 1,
          unitPrice: 1,
          sourceCode: MANUAL_ENTRY_SOURCE_CODE,
        }),
      ),
    ).rejects.toThrow();
    expect(
      await rowsOf(tx => tx.select().from(orderLine), adminA),
    ).toHaveLength(1);
  });

  it("should refuse an ad spend line written under Business A's name by Business B", async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(adSpend).values({
          businessId: 'biz-a',
          shopId: shopA,
          spendDate: '2026-12-02',
          campaignName: 'Injected',
          spend: 1,
          sourceCode: MANUAL_ENTRY_SOURCE_CODE,
        }),
      ),
    ).rejects.toThrow();
    expect(await rowsOf(tx => tx.select().from(adSpend), adminA)).toHaveLength(
      0,
    );
  });

  it("should refuse a settlement line written under Business A's name by Business B", async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(settlementLine).values({
          businessId: 'biz-a',
          shopId: shopA,
          settlementId: 'ST-INJECTED',
          settledDate: '2026-12-05',
          netAmount: 1,
          sourceCode: MANUAL_ENTRY_SOURCE_CODE,
        }),
      ),
    ).rejects.toThrow();
    expect(
      await rowsOf(tx => tx.select().from(settlementLine), adminA),
    ).toHaveLength(0);
  });
});

describe('createManualEntry: order outcome', () => {
  const outcomeOfOrder = () =>
    rowsOf(tx =>
      tx
        .select({
          outcome: salesOrder.outcome,
          paymentMethod: salesOrder.paymentMethod,
        })
        .from(salesOrder)
        .where(eq(salesOrder.platformOrderId, '580123')),
    );

  it('should store the outcome the Admin chose for a cancelled order', async () => {
    await save(
      adminA,
      orderText({ status: 'cancelled', outcome: 'buyer_cancel' }),
    );

    expect(await outcomeOfOrder()).toEqual([
      { outcome: 'buyer_cancel', paymentMethod: null },
    ]);
  });

  it('should store a cancelled order with no outcome chosen as unclassified', async () => {
    await save(adminA, orderText({ status: 'cancelled' }));

    expect((await outcomeOfOrder())[0].outcome).toBe('unclassified');
  });

  it('should store a completed order as valid', async () => {
    await save(adminA, orderText({ status: 'completed' }));

    expect((await outcomeOfOrder())[0].outcome).toBe('valid');
  });
});
