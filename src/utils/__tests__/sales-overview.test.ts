import { describe, expect, it } from 'vitest';
import type { SalesOverviewOrder } from '@/types';
import { summarizeSalesOverview } from '../sales-overview';

const order = (overrides: Partial<SalesOverviewOrder>): SalesOverviewOrder => ({
  status: 'completed',
  outcome: 'valid',
  lines: [{ quantity: 1, price: 100_000, discount: 0 }],
  ...overrides,
});

describe('summarizeSalesOverview', () => {
  it('should sum gross sales from every placed order', () => {
    const summary = summarizeSalesOverview([
      order({ lines: [{ quantity: 2, price: 100_000, discount: 10_000 }] }),
      order({
        status: 'to_ship',
        lines: [{ quantity: 1, price: 50_000, discount: 0 }],
      }),
    ]);

    expect(summary.grossSales).toBe(190_000 + 50_000);
    expect(summary.totalOrders).toBe(2);
  });

  it('should count completed, cancelled and returned orders by status', () => {
    const summary = summarizeSalesOverview([
      order({ status: 'completed' }),
      order({ status: 'shipping' }),
      order({ status: 'cancelled', outcome: 'buyer_cancel' }),
      order({ status: 'returned', outcome: 'return_refund' }),
    ]);

    expect(summary.completedOrders).toBe(1);
    expect(summary.cancelledOrders).toBe(1);
    expect(summary.returnedOrders).toBe(1);
    expect(summary.totalOrders).toBe(4);
  });

  it('should compute net revenue as gross minus cancelled minus returned value', () => {
    const summary = summarizeSalesOverview([
      order({
        status: 'completed',
        lines: [{ quantity: 1, price: 300_000, discount: 0 }],
      }),
      order({
        status: 'cancelled',
        outcome: 'seller_cancel',
        lines: [{ quantity: 1, price: 200_000, discount: 0 }],
      }),
      order({
        status: 'returned',
        outcome: 'return_refund',
        lines: [{ quantity: 1, price: 100_000, discount: 0 }],
      }),
    ]);

    expect(summary.grossSales).toBe(600_000);
    expect(summary.netRevenue).toBe(300_000);
    expect(summary.netRevenue).toBe(summary.grossSales - 200_000 - 100_000);
  });

  it('should compute average order value as gross over placed orders', () => {
    const summary = summarizeSalesOverview([
      order({ lines: [{ quantity: 1, price: 100_000, discount: 0 }] }),
      order({ lines: [{ quantity: 1, price: 300_000, discount: 0 }] }),
    ]);

    expect(summary.averageOrderValue).toBe(200_000);
  });

  it('should compute completion, cancellation and return rates over placed orders', () => {
    const summary = summarizeSalesOverview([
      order({ status: 'completed' }),
      order({ status: 'completed' }),
      order({ status: 'cancelled', outcome: 'buyer_cancel' }),
      order({ status: 'returned', outcome: 'return_refund' }),
    ]);

    expect(summary.completionRate).toBe(0.5);
    expect(summary.cancellationRate).toBe(0.25);
    expect(summary.returnRate).toBe(0.25);
  });

  it('should count each outcome and keep unclassified apart from the rates', () => {
    const summary = summarizeSalesOverview([
      order({ status: 'cancelled', outcome: 'buyer_cancel' }),
      order({ status: 'cancelled', outcome: 'seller_cancel' }),
      order({ status: 'returned', outcome: 'failed_delivery' }),
      order({ status: 'returned', outcome: 'return_refund' }),
      order({ status: 'returned', outcome: 'unclassified' }),
      order({ status: 'completed' }),
    ]);

    expect(summary.outcomes.buyerCancel).toBe(1);
    expect(summary.outcomes.sellerCancel).toBe(1);
    expect(summary.outcomes.failedDelivery).toBe(1);
    expect(summary.outcomes.returnRefund).toBe(1);
    expect(summary.outcomes.unclassified).toBe(1);
    expect(summary.outcomes.buyerCancelRate).toBe(1 / 6);
  });

  it('should return null for averages and rates when there are no orders', () => {
    const summary = summarizeSalesOverview([]);

    expect(summary.totalOrders).toBe(0);
    expect(summary.grossSales).toBe(0);
    expect(summary.averageOrderValue).toBeNull();
    expect(summary.completionRate).toBeNull();
    expect(summary.cancellationRate).toBeNull();
    expect(summary.returnRate).toBeNull();
  });
});
