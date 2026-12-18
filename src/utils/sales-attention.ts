import type { AttentionCounts, SalesOverviewOrder } from '@/types';
import { isCancelledOrder } from './metrics';

// The needs-attention strip (spec m4-sales.md, Q-SAL-11). Counts only, never order rows.
// A card that needs a later ticket (claim list T-143, reconciliation T-145) is null: not
// available yet, which is not the same as 0.

/** Cancelled orders whose cancel-by is System (card 4). */
export const countSystemCancelled = (orders: SalesOverviewOrder[]) =>
  orders.filter(
    order => isCancelledOrder(order.status) && order.cancelledBy === 'System',
  ).length;

/** The strip is hidden only when all four counts are 0. A null card is not 0, so it keeps the strip. */
export const isAttentionStripHidden = (counts: AttentionCounts) =>
  counts.systemCancelled === 0 &&
  counts.claimable === 0 &&
  counts.dueSoon === 0 &&
  counts.reconciliation === 0;
