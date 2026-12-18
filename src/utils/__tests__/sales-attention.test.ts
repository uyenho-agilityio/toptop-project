import { describe, expect, it } from 'vitest';
import type { AttentionCounts, SalesOverviewOrder } from '@/types';
import {
  countSystemCancelled,
  isAttentionStripHidden,
} from '../sales-attention';

const order = (overrides: Partial<SalesOverviewOrder>): SalesOverviewOrder => ({
  status: 'completed',
  outcome: 'valid',
  lines: [{ quantity: 1, price: 100_000, discount: 0 }],
  ...overrides,
});

const counts = (overrides: Partial<AttentionCounts>): AttentionCounts => ({
  systemCancelled: 0,
  claimable: null,
  dueSoon: null,
  reconciliation: null,
  ...overrides,
});

describe('countSystemCancelled', () => {
  it('should count only cancelled orders whose cancel-by is System', () => {
    const count = countSystemCancelled([
      order({ status: 'cancelled', cancelledBy: 'System' }),
      order({ status: 'cancelled', cancelledBy: 'Buyer' }),
      order({ status: 'completed', cancelledBy: 'System' }),
      order({ status: 'cancelled', cancelledBy: null }),
    ]);

    expect(count).toBe(1);
  });
});

describe('isAttentionStripHidden', () => {
  it('should hide the strip when every count is 0', () => {
    expect(
      isAttentionStripHidden(
        counts({
          systemCancelled: 0,
          claimable: 0,
          dueSoon: 0,
          reconciliation: 0,
        }),
      ),
    ).toBe(true);
  });

  it('should show the strip when any count is above 0', () => {
    expect(isAttentionStripHidden(counts({ systemCancelled: 2 }))).toBe(false);
  });

  it('should show the strip while a card is not available, since null is not 0', () => {
    expect(isAttentionStripHidden(counts({ systemCancelled: 0 }))).toBe(false);
  });
});
