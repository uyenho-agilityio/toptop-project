import { describe, expect, it } from 'vitest';
import { amountOwed, paymentStatus } from '../payment-status';

// Payment status of a purchase record (T-78, spec m3-suppliers, Q-PAY-1). The deposit
// counts as paid (design Q2). A cancelled payment counts for nothing. The amount owed never
// goes below 0. Amounts are whole VND.

const record = (overrides: Record<string, unknown> = {}) => ({
  total: 100000,
  depositAmount: 0,
  payments: [],
  ...overrides,
});

const payment = (amount: number, cancelledAt: string | null = null) => ({
  amount,
  cancelledAt,
});

describe('payment status', () => {
  it('should show Not paid with the whole total owed when nothing is paid', () => {
    const current = record();

    expect(amountOwed(current)).toBe(100000);
    expect(paymentStatus(current)).toBe('not_paid');
  });

  it('should show Partly paid with the rest owed after a partial payment', () => {
    const current = record({ payments: [payment(30000)] });

    expect(amountOwed(current)).toBe(70000);
    expect(paymentStatus(current)).toBe('partly_paid');
  });

  it('should show Paid in full with nothing owed when the payments cover the total', () => {
    const current = record({ payments: [payment(60000), payment(40000)] });

    expect(amountOwed(current)).toBe(0);
    expect(paymentStatus(current)).toBe('paid_in_full');
  });

  it('should count a deposit as paid, so a deposit alone is Partly paid', () => {
    const current = record({ depositAmount: 20000 });

    expect(amountOwed(current)).toBe(80000);
    expect(paymentStatus(current)).toBe('partly_paid');
  });

  it('should show Paid in full when the deposit equals the total', () => {
    const current = record({ depositAmount: 100000 });

    expect(amountOwed(current)).toBe(0);
    expect(paymentStatus(current)).toBe('paid_in_full');
  });

  it('should ignore a cancelled payment', () => {
    const current = record({
      payments: [payment(30000, '2026-12-06T03:00:00Z')],
    });

    expect(amountOwed(current)).toBe(100000);
    expect(paymentStatus(current)).toBe('not_paid');
  });
});
