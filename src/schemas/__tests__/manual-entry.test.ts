import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adSpendEntrySchema,
  manualEntryInputSchema,
  manualOrderUpdateSchema,
  orderEntrySchema,
  settlementLineEntrySchema,
} from '../manual-entry';

// The manual entry form and the import (T-37) validate rows with these schemas
// (spec m2-import-entry, T-40). Input is the text the form or a file sends;
// output is the typed value.

const SHOP_ID = '0f0c2c3e-6a4b-4a57-9d2e-1f6f3a2b9c11';

// The issue codes of a failed parse: `path` joined with dots, and the code.
const issuesOf = (result: {
  success: boolean;
  error?: { issues: unknown[] };
}) =>
  result.success
    ? []
    : (result.error!.issues as { path: PropertyKey[]; message: string }[]).map(
        issue => ({
          path: issue.path.map(String).join('.'),
          code: issue.message,
        }),
      );

const validLine = {
  sku: 'AO-01',
  productName: '',
  quantity: '2',
  unitPrice: '150.000',
  discount: '',
};

const validOrder = {
  platformOrderId: ' 580123 ',
  orderTime: '2026-12-02 10:30',
  status: 'completed',
  buyerNote: '',
  lines: [validLine],
};

afterEach(() => {
  vi.useRealTimers();
});

describe('orderEntrySchema', () => {
  it('should parse text into typed values and trim the order id', () => {
    const parsed = orderEntrySchema.parse(validOrder);

    expect(parsed).toEqual({
      platformOrderId: '580123',
      orderTime: '2026-12-02T10:30:00+07:00',
      status: 'completed',
      buyerNote: null,
      lines: [
        {
          sku: 'AO-01',
          productName: null,
          quantity: 2,
          unitPrice: 150000,
          discount: 0,
        },
      ],
    });
  });

  it('should accept a day/month/year order time, read in Vietnam time', () => {
    const parsed = orderEntrySchema.parse({
      ...validOrder,
      orderTime: '2/12/2026 9:05',
    });

    expect(parsed.orderTime).toBe('2026-12-02T09:05:00+07:00');
  });

  it('should refuse an order id that is empty', () => {
    expect(
      issuesOf(
        orderEntrySchema.safeParse({ ...validOrder, platformOrderId: ' ' }),
      ),
    ).toEqual([{ path: 'platformOrderId', code: 'required' }]);
  });

  it('should refuse an order time that is not a real time', () => {
    expect(
      issuesOf(
        orderEntrySchema.safeParse({
          ...validOrder,
          orderTime: '2026-02-30 10:00',
        }),
      ),
    ).toEqual([{ path: 'orderTime', code: 'invalidTime' }]);
  });

  it('should refuse an order time more than one day in the future', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00+07:00'));

    expect(
      issuesOf(
        orderEntrySchema.safeParse({
          ...validOrder,
          orderTime: '2026-12-04 10:00',
        }),
      ),
    ).toEqual([{ path: 'orderTime', code: 'futureTime' }]);
    expect(
      orderEntrySchema.safeParse({
        ...validOrder,
        orderTime: '2026-12-03 10:00',
      }).success,
    ).toBe(true);
  });

  it('should refuse a status that is not an order status', () => {
    expect(
      issuesOf(orderEntrySchema.safeParse({ ...validOrder, status: 'paid' })),
    ).toEqual([{ path: 'status', code: 'invalidStatus' }]);
  });

  it('should refuse an order with no line', () => {
    expect(
      issuesOf(orderEntrySchema.safeParse({ ...validOrder, lines: [] })),
    ).toEqual([{ path: 'lines', code: 'lineRequired' }]);
  });

  it('should refuse a quantity that is zero, fractional or not a number', () => {
    const withQuantity = (quantity: string) =>
      issuesOf(
        orderEntrySchema.safeParse({
          ...validOrder,
          lines: [{ ...validLine, quantity }],
        }),
      );

    expect(withQuantity('0')).toEqual([
      { path: 'lines.0.quantity', code: 'positive' },
    ]);
    expect(withQuantity('1.5')).toEqual([
      { path: 'lines.0.quantity', code: 'wholeNumber' },
    ]);
    expect(withQuantity('abc')).toEqual([
      { path: 'lines.0.quantity', code: 'wholeNumber' },
    ]);
  });

  it('should refuse a unit price that is fractional or negative', () => {
    const withPrice = (unitPrice: string) =>
      issuesOf(
        orderEntrySchema.safeParse({
          ...validOrder,
          lines: [{ ...validLine, unitPrice }],
        }),
      );

    expect(withPrice('12.5')).toEqual([
      { path: 'lines.0.unitPrice', code: 'wholeNumber' },
    ]);
    expect(withPrice('-1')).toEqual([
      { path: 'lines.0.unitPrice', code: 'nonNegative' },
    ]);
  });

  it('should refuse a discount larger than the line value', () => {
    expect(
      issuesOf(
        orderEntrySchema.safeParse({
          ...validOrder,
          lines: [{ ...validLine, discount: '300.001' }],
        }),
      ),
    ).toEqual([{ path: 'lines.0.discount', code: 'discountTooHigh' }]);
  });
});

describe('adSpendEntrySchema', () => {
  const validSpend = {
    spendDate: '2/12/2026',
    campaignId: '',
    campaignName: 'Flash sale',
    spend: '1.200.000',
    impressions: '',
    clicks: '340',
    attributedRevenue: '',
  };

  it('should parse the ad spend line, with blank optional numbers as null', () => {
    expect(adSpendEntrySchema.parse(validSpend)).toEqual({
      spendDate: '2026-12-02',
      campaignId: null,
      campaignName: 'Flash sale',
      spend: 1200000,
      impressions: null,
      clicks: 340,
      attributedRevenue: null,
    });
  });

  it('should refuse a day that does not exist', () => {
    expect(
      issuesOf(
        adSpendEntrySchema.safeParse({ ...validSpend, spendDate: '31/2/2026' }),
      ),
    ).toEqual([{ path: 'spendDate', code: 'invalidDay' }]);
  });

  it('should refuse a campaign with no name', () => {
    expect(
      issuesOf(
        adSpendEntrySchema.safeParse({ ...validSpend, campaignName: '' }),
      ),
    ).toEqual([{ path: 'campaignName', code: 'required' }]);
  });

  it('should refuse a negative spend and a fractional click count', () => {
    expect(
      issuesOf(adSpendEntrySchema.safeParse({ ...validSpend, spend: '-5' })),
    ).toEqual([{ path: 'spend', code: 'nonNegative' }]);
    expect(
      issuesOf(adSpendEntrySchema.safeParse({ ...validSpend, clicks: '1.5' })),
    ).toEqual([{ path: 'clicks', code: 'wholeNumber' }]);
  });
});

describe('settlementLineEntrySchema', () => {
  const validSettlement = {
    settlementId: 'ST-2026-48',
    settledDate: '2026-12-05',
    platformOrderId: '580123',
    lineReference: '',
    grossAmount: '150.000',
    platformFee: '-7.500',
    transactionFee: '',
    shippingFee: '',
    adjustments: '',
    withheldTax: '',
    netAmount: '142.500',
  };

  it('should parse signed fees and a net amount, blank optional amounts as null', () => {
    expect(settlementLineEntrySchema.parse(validSettlement)).toEqual({
      settlementId: 'ST-2026-48',
      settledDate: '2026-12-05',
      platformOrderId: '580123',
      lineReference: null,
      grossAmount: 150000,
      platformFee: -7500,
      transactionFee: null,
      shippingFee: null,
      adjustments: null,
      withheldTax: null,
      netAmount: 142500,
    });
  });

  it('should refuse a line with neither a platform order id nor a line reference', () => {
    expect(
      issuesOf(
        settlementLineEntrySchema.safeParse({
          ...validSettlement,
          platformOrderId: '',
        }),
      ),
    ).toEqual([{ path: 'lineReference', code: 'orderOrLineRequired' }]);
  });

  it('should refuse a blank net amount', () => {
    expect(
      issuesOf(
        settlementLineEntrySchema.safeParse({
          ...validSettlement,
          netAmount: '',
        }),
      ),
    ).toEqual([{ path: 'netAmount', code: 'required' }]);
  });
});

describe('manualEntryInputSchema', () => {
  it('should accept one record of a type for a shop', () => {
    const parsed = manualEntryInputSchema.parse({
      recordType: 'ad_spend',
      shopId: SHOP_ID,
      entry: {
        spendDate: '2026-12-02',
        campaignId: '',
        campaignName: 'Flash sale',
        spend: '100',
        impressions: '',
        clicks: '',
        attributedRevenue: '',
      },
    });

    expect(parsed.recordType).toBe('ad_spend');
    expect(parsed.entry).toMatchObject({
      spend: 100,
      campaignName: 'Flash sale',
    });
  });

  it('should refuse a record type that is not one of the three', () => {
    expect(
      manualEntryInputSchema.safeParse({
        recordType: 'expense',
        shopId: SHOP_ID,
        entry: {},
      }).success,
    ).toBe(false);
  });

  it('should refuse a shop id that is not a UUID', () => {
    expect(
      manualEntryInputSchema.safeParse({
        recordType: 'order',
        shopId: 'shop-1',
        entry: validOrder,
      }).success,
    ).toBe(false);
  });

  it('should drop any key the schema does not name, so a client cannot set the source', () => {
    const parsed = manualEntryInputSchema.parse({
      recordType: 'order',
      shopId: SHOP_ID,
      entry: validOrder,
      source: 'import_file',
    });

    expect(parsed).not.toHaveProperty('source');
  });
});

describe('orderEntrySchema: order outcome', () => {
  it('should keep an outcome chosen for a cancelled order', () => {
    const parsed = orderEntrySchema.parse({
      ...validOrder,
      status: 'cancelled',
      outcome: 'seller_cancel',
    });

    expect(parsed.outcome).toBe('seller_cancel');
  });

  it('should keep an outcome chosen for a returned order', () => {
    const parsed = orderEntrySchema.parse({
      ...validOrder,
      status: 'returned',
      outcome: 'return_refund',
    });

    expect(parsed.outcome).toBe('return_refund');
  });

  it('should refuse an outcome on an order that is not cancelled or returned', () => {
    const result = orderEntrySchema.safeParse({
      ...validOrder,
      status: 'completed',
      outcome: 'buyer_cancel',
    });

    expect(issuesOf(result)).toContainEqual({
      path: 'outcome',
      code: 'invalidOutcome',
    });
  });

  it('should refuse valid or unclassified as a chosen outcome', () => {
    for (const outcome of ['valid', 'unclassified']) {
      const result = orderEntrySchema.safeParse({
        ...validOrder,
        status: 'cancelled',
        outcome,
      });

      expect(issuesOf(result)).toContainEqual({
        path: 'outcome',
        code: 'invalidOutcome',
      });
    }
  });
});

describe('manualOrderUpdateSchema', () => {
  it('should accept a status with no outcome for a completed order', () => {
    expect(manualOrderUpdateSchema.parse({ status: 'completed' })).toEqual({
      status: 'completed',
    });
  });

  it('should keep the outcome chosen for a returned order', () => {
    expect(
      manualOrderUpdateSchema.parse({
        status: 'returned',
        outcome: 'return_refund',
      }).outcome,
    ).toBe('return_refund');
  });

  it('should refuse an outcome on an order that is not cancelled or returned', () => {
    const result = manualOrderUpdateSchema.safeParse({
      status: 'shipping',
      outcome: 'buyer_cancel',
    });

    expect(issuesOf(result)).toContainEqual({
      path: 'outcome',
      code: 'invalidOutcome',
    });
  });
});
