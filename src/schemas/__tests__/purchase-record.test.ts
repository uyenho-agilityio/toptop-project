import { describe, expect, it } from 'vitest';
import { createPurchaseRecordInputSchema } from '../purchase-record';

// Purchase records (T-77, spec m3-suppliers, Q-PUR-1, Q-PUR-3, Q-PAY-4). The same rules
// run in the form and on the server. Totals are whole VND.

const SUPPLIER_ID = '11111111-1111-4111-8111-111111111111';
const ITEM_ID = '22222222-2222-4222-8222-222222222222';

const line = (overrides: Record<string, unknown> = {}) => ({
  skuId: ITEM_ID,
  quantity: 10,
  unitKind: 'stock',
  unitPrice: 25000,
  ...overrides,
});

const record = (overrides: Record<string, unknown> = {}) => ({
  supplierId: SUPPLIER_ID,
  orderDate: '2026-12-01',
  dueDate: null,
  depositAmount: 0,
  lines: [line()],
  ...overrides,
});

describe('createPurchaseRecordInputSchema', () => {
  it('should accept a record with one line and default the deposit to 0', () => {
    const parsed = createPurchaseRecordInputSchema.parse(record());

    expect(parsed).toEqual({
      supplierId: SUPPLIER_ID,
      orderDate: '2026-12-01',
      dueDate: null,
      depositAmount: 0,
      lines: [
        {
          skuId: ITEM_ID,
          quantity: 10,
          unitKind: 'stock',
          unitPrice: 25000,
        },
      ],
    });
  });

  it('should refuse a record with no lines', () => {
    const result = createPurchaseRecordInputSchema.safeParse(
      record({ lines: [] }),
    );

    expect(result.success).toBe(false);
  });

  it('should refuse a quantity that is not a whole number of at least 1', () => {
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ quantity: 1.5 })] }),
      ).success,
    ).toBe(false);
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ quantity: 0 })] }),
      ).success,
    ).toBe(false);
  });

  it('should refuse a unit price that is negative or not whole VND', () => {
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ unitPrice: -1 })] }),
      ).success,
    ).toBe(false);
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ unitPrice: 2500.5 })] }),
      ).success,
    ).toBe(false);
  });

  it('should accept a line in the purchase unit and refuse any other unit kind', () => {
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ unitKind: 'purchase' })] }),
      ).success,
    ).toBe(true);
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines: [line({ unitKind: 'carton' })] }),
      ).success,
    ).toBe(false);
  });

  it('should accept a deposit equal to the total and refuse one above it', () => {
    // Two lines: 10 x 25,000 and 4 x 10,000 = 290,000 total.
    const lines = [
      line({ quantity: 10, unitPrice: 25000 }),
      line({ quantity: 4, unitPrice: 10000 }),
    ];

    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines, depositAmount: 290000 }),
      ).success,
    ).toBe(true);
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ lines, depositAmount: 290001 }),
      ).success,
    ).toBe(false);
  });

  it('should refuse a due date before the order date and accept one on the order date', () => {
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ dueDate: '2026-11-30' }),
      ).success,
    ).toBe(false);
    expect(
      createPurchaseRecordInputSchema.safeParse(
        record({ dueDate: '2026-12-01' }),
      ).success,
    ).toBe(true);
  });
});
