// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { supplierAnalysisQuerySchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { purchaseRecord, supplier } from '../database/tables';
import { readSupplierAnalysis } from '../supplier-analysis';

// Business (tenant) isolation of the supplier analysis (T-81, Q-PERM-2). Each Business reads
// its own purchases only, through RLS, as the app role.

let testDb: TestDb;

const NOW = new Date('2026-12-10T05:00:00Z');
const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SUPPLIER_B = '30000000-0000-4000-8000-00000000000b';
const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const query = supplierAnalysisQuerySchema.parse({
  period: 'custom',
  from: '2026-12-01',
  to: '2026-12-10',
});

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate purchase_payment, purchase_record, sku_supplier, sku_purchase_unit, sku, product,
      supplier, data_change_log, stock_movement, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(supplier).values([
    { id: SUPPLIER_A, businessId: 'biz-a', name: 'Xuong A' },
    { id: SUPPLIER_B, businessId: 'biz-b', name: 'Xuong B' },
  ]);
  // One waiting record in each Business, worth a different amount.
  await testDb.db.insert(purchaseRecord).values([
    {
      id: '60000000-0000-4000-8000-0000000000a1',
      businessId: 'biz-a',
      supplierId: SUPPLIER_A,
      number: 'PO-A001',
      status: 'waiting',
      orderDate: '2026-12-08',
      total: 120000,
    },
    {
      id: '60000000-0000-4000-8000-0000000000b1',
      businessId: 'biz-b',
      supplierId: SUPPLIER_B,
      number: 'PO-B001',
      status: 'waiting',
      orderDate: '2026-12-08',
      total: 900000,
    },
  ]);
  await testDb.actAsApp();
});

describe('readSupplierAnalysis Business isolation', () => {
  it('should show a Business only its own incoming purchases and suppliers', async () => {
    const result = await readSupplierAnalysis(testDb.db, adminA, query, NOW);

    expect(result.figures.incoming).toEqual({ amount: 120000, count: 1 });
    expect(result.latest.rows.map(row => row.recordNumber)).toEqual([
      'PO-A001',
    ]);
    expect(result.suppliers.rows).toEqual([]);
  });

  it('should show the other Business its own figures, never the first Business records', async () => {
    const result = await readSupplierAnalysis(testDb.db, adminB, query, NOW);

    expect(result.figures.incoming).toEqual({ amount: 900000, count: 1 });
    expect(result.latest.rows.map(row => row.recordNumber)).toEqual([
      'PO-B001',
    ]);
  });
});
