import { describe, expect, it } from 'vitest';
import {
  cancelPaymentInputSchema,
  recordPaymentInputSchema,
} from '../purchase-payment';

// Payments on a purchase record (T-78, spec m3-suppliers, Q-PAY-1, Q-PAY-2). The same
// rules run in the form and on the server. Amounts are whole VND.

const payment = (overrides: Record<string, unknown> = {}) => ({
  amount: 50000,
  paidOn: '2026-12-05',
  source: 'cash',
  note: null,
  ...overrides,
});

describe('recordPaymentInputSchema', () => {
  it('should accept a whole-VND payment with a source from the list', () => {
    const parsed = recordPaymentInputSchema.parse(payment());

    expect(parsed).toEqual({
      amount: 50000,
      paidOn: '2026-12-05',
      source: 'cash',
      note: null,
    });
  });

  it('should refuse an amount that is not a whole number of VND', () => {
    expect(() =>
      recordPaymentInputSchema.parse(payment({ amount: 50000.5 })),
    ).toThrow();
  });

  it('should refuse an amount of 0 or less', () => {
    expect(() =>
      recordPaymentInputSchema.parse(payment({ amount: 0 })),
    ).toThrow();
    expect(() =>
      recordPaymentInputSchema.parse(payment({ amount: -1000 })),
    ).toThrow();
  });

  it('should refuse an amount above the whole-VND maximum of T-77', () => {
    expect(() =>
      recordPaymentInputSchema.parse(payment({ amount: 1000000000001 })),
    ).toThrow();
  });

  it('should accept only the four payment sources', () => {
    for (const source of ['cash', 'bank_transfer', 'e_wallet', 'other'])
      expect(() =>
        recordPaymentInputSchema.parse(payment({ source })),
      ).not.toThrow();
    expect(() =>
      recordPaymentInputSchema.parse(payment({ source: 'crypto' })),
    ).toThrow();
  });

  it('should accept a note of 500 characters and refuse 501', () => {
    expect(() =>
      recordPaymentInputSchema.parse(payment({ note: 'a'.repeat(500) })),
    ).not.toThrow();
    expect(() =>
      recordPaymentInputSchema.parse(payment({ note: 'a'.repeat(501) })),
    ).toThrow();
  });

  it('should refuse a payment date that is not an ISO date', () => {
    expect(() =>
      recordPaymentInputSchema.parse(payment({ paidOn: '05/12/2026' })),
    ).toThrow();
  });
});

describe('cancelPaymentInputSchema', () => {
  it('should trim the reason and keep it', () => {
    expect(
      cancelPaymentInputSchema.parse({ reason: '  wrong amount  ' }),
    ).toEqual({ reason: 'wrong amount' });
  });

  it('should refuse an empty or blank reason', () => {
    expect(() => cancelPaymentInputSchema.parse({ reason: '' })).toThrow();
    expect(() => cancelPaymentInputSchema.parse({ reason: '   ' })).toThrow();
  });

  it('should refuse a reason longer than 500 characters', () => {
    expect(() =>
      cancelPaymentInputSchema.parse({ reason: 'a'.repeat(501) }),
    ).toThrow();
  });
});
