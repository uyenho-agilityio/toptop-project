import type {
  MetricChange,
  SalesOverviewChanges,
  SalesOverviewSummary,
} from '@/types';
import { computeChange } from './change';

// The change of each Sales overview card against the previous period (spec m4-sales.md and
// Q-ENG-8). Counts and averages are percent changes; rates are in percentage points. For
// cancelled and returned figures a rise is bad, so they carry `isInverse`. A card with no
// previous value gets no entry, so the card shows no change line rather than 0.

type CardRule = {
  kind: MetricChange['kind'];
  isInverse: boolean;
  read: (summary: SalesOverviewSummary) => number | null;
};

const CARD_RULES: Record<keyof SalesOverviewChanges, CardRule> = {
  grossSales: { kind: 'percent', isInverse: false, read: s => s.grossSales },
  netRevenue: { kind: 'percent', isInverse: false, read: s => s.netRevenue },
  averageOrderValue: {
    kind: 'percent',
    isInverse: false,
    read: s => s.averageOrderValue,
  },
  totalOrders: { kind: 'percent', isInverse: false, read: s => s.totalOrders },
  completedOrders: {
    kind: 'percent',
    isInverse: false,
    read: s => s.completedOrders,
  },
  cancelledOrders: {
    kind: 'percent',
    isInverse: true,
    read: s => s.cancelledOrders,
  },
  returnedOrders: {
    kind: 'percent',
    isInverse: true,
    read: s => s.returnedOrders,
  },
  completionRate: {
    kind: 'points',
    isInverse: false,
    read: s => s.completionRate,
  },
  cancellationRate: {
    kind: 'points',
    isInverse: true,
    read: s => s.cancellationRate,
  },
  returnRate: { kind: 'points', isInverse: true, read: s => s.returnRate },
};

/** The change of every card against the previous period, for the cards that have both values. */
export const compareSalesOverview = (
  current: SalesOverviewSummary,
  previous: SalesOverviewSummary,
): SalesOverviewChanges => {
  const changes: SalesOverviewChanges = {};
  for (const key of Object.keys(CARD_RULES) as (keyof SalesOverviewChanges)[]) {
    const rule = CARD_RULES[key];
    const now = rule.read(current);
    const before = rule.read(previous);
    if (now === null || before === null) continue;
    const change = computeChange({
      current: now,
      previous: before,
      kind: rule.kind,
      isInverse: rule.isInverse,
    });
    if (change.value === null) continue;
    changes[key] = change;
  }
  return changes;
};
