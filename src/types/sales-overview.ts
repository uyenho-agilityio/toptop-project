import type { OrderOutcome } from '@/constants';
import type { MetricChange } from './metrics';
import type { OrderLineRecord, OrderStatus } from './metrics';

/** One placed order as the Sales overview reads it (spec m4-sales.md, Q-SAL-1). */
export type SalesOverviewOrder = {
  status: OrderStatus;
  outcome: OrderOutcome;
  lines: readonly OrderLineRecord[];
  /** Who cancelled the order as the file states it (`System`, `Buyer`, `Seller`); null if unknown. */
  cancelledBy?: string | null;
};

/** The four needs-attention counts (Q-SAL-11). null = not available yet, which is not 0. */
export type AttentionCounts = {
  systemCancelled: number;
  claimable: number | null;
  dueSoon: number | null;
  reconciliation: number | null;
};

/** Counts and rates for each outcome of a cancelled or returned order (Q-OUT-2). */
export type SalesOverviewOutcomes = {
  buyerCancel: number;
  sellerCancel: number;
  failedDelivery: number;
  returnRefund: number;
  unclassified: number;
  buyerCancelRate: number | null;
  sellerCancelRate: number | null;
  failedDeliveryRate: number | null;
  returnRefundRate: number | null;
};

/** The Sales overview figures for one period. A rate or average is null when it has no base. */
export type SalesOverviewSummary = {
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  grossSales: number;
  cancelledValue: number;
  returnedValue: number;
  netRevenue: number;
  averageOrderValue: number | null;
  completionRate: number | null;
  cancellationRate: number | null;
  returnRate: number | null;
  outcomes: SalesOverviewOutcomes;
};

/** The Sales overview figures for the page: the summary plus the needs-attention counts. */
export type SalesOverviewPage = SalesOverviewSummary & {
  attention: AttentionCounts;
  changes: SalesOverviewChanges;
};

/** The change against the previous period for each card. A card without a previous value has no entry. */
export type SalesOverviewCardKey =
  | 'grossSales'
  | 'netRevenue'
  | 'averageOrderValue'
  | 'totalOrders'
  | 'completedOrders'
  | 'cancelledOrders'
  | 'returnedOrders'
  | 'completionRate'
  | 'cancellationRate'
  | 'returnRate';

/** The change against the previous period for each card. A card without a previous value has no entry. */
export type SalesOverviewChanges = Partial<
  Record<SalesOverviewCardKey, MetricChange>
>;
