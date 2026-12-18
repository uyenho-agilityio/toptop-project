import { describe, expect, it } from 'vitest';
import type { SalesOverviewSummary } from '@/types';
import { compareSalesOverview } from '../sales-changes';

const summary = (
  overrides: Partial<SalesOverviewSummary> = {},
): SalesOverviewSummary => ({
  totalOrders: 0,
  completedOrders: 0,
  cancelledOrders: 0,
  returnedOrders: 0,
  grossSales: 0,
  cancelledValue: 0,
  returnedValue: 0,
  netRevenue: 0,
  averageOrderValue: null,
  completionRate: null,
  cancellationRate: null,
  returnRate: null,
  outcomes: {
    buyerCancel: 0,
    sellerCancel: 0,
    failedDelivery: 0,
    returnRefund: 0,
    unclassified: 0,
    buyerCancelRate: null,
    sellerCancelRate: null,
    failedDeliveryRate: null,
    returnRefundRate: null,
  },
  ...overrides,
});

describe('compareSalesOverview', () => {
  it('should show a percent rise in gross sales against the previous period as good', () => {
    const changes = compareSalesOverview(
      summary({ grossSales: 440_000 }),
      summary({ grossSales: 100_000 }),
    );

    expect(changes.grossSales).toEqual({
      kind: 'percent',
      value: 3.4,
      direction: 'up',
      tone: 'good',
    });
  });

  it('should show a rise in the cancellation rate in percentage points as bad', () => {
    const changes = compareSalesOverview(
      summary({ cancellationRate: 0.25 }),
      summary({ cancellationRate: 0.2 }),
    );

    expect(changes.cancellationRate?.kind).toBe('points');
    expect(changes.cancellationRate?.value).toBeCloseTo(5);
    expect(changes.cancellationRate?.direction).toBe('up');
    expect(changes.cancellationRate?.tone).toBe('bad');
  });

  it('should show a fall in completed orders as bad', () => {
    const changes = compareSalesOverview(
      summary({ completedOrders: 1 }),
      summary({ completedOrders: 2 }),
    );

    expect(changes.completedOrders?.value).toBeCloseTo(-0.5);
    expect(changes.completedOrders?.direction).toBe('down');
    expect(changes.completedOrders?.tone).toBe('bad');
  });

  it('should leave a card without a previous value out, not show 0', () => {
    const changes = compareSalesOverview(
      summary({ totalOrders: 3, averageOrderValue: 146_667 }),
      summary({ totalOrders: 0, averageOrderValue: null }),
    );

    expect(changes.totalOrders).toBeUndefined();
    expect(changes.averageOrderValue).toBeUndefined();
  });
});
