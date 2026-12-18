import { METRIC_CHANGE_RULES } from '@/constants';
import { businessScopeSchema } from '@/schemas';
import type {
  DateRange,
  MetricName,
  Metrics,
  MetricsComparison,
  MetricsInput,
  OrderRecord,
  Unavailable,
} from '@/types';
import { computeChange } from './change';
import {
  computeOrderCosts,
  type AffiliateFacts,
  type CostRates,
  type CostUnavailable,
  type CostValue,
  type SettlementFacts,
} from './order-cost';

/** The fee facts of one order: its settlement and affiliate lines, and the Business's rates. */
export type OrderCostFacts = {
  orderId: string;
  manual: boolean;
  settlement: SettlementFacts | null;
  affiliate: AffiliateFacts | null;
  rates: CostRates | null;
  /** The order's cost of goods, from the lot costs of its units (T-27). */
  costOfGoods?: CostValue;
};

/** One variable cost of the engine: the total, with its estimated part, or not available. */
export type CostTotal = { value: number; estimated: number } | CostUnavailable;

export const VARIABLE_COST_NAMES = [
  'platformFee',
  'transactionFee',
  'shipping',
  'packaging',
  'affiliate',
  'withheldTax',
  'costOfGoods',
] as const;

export type VariableCostName = (typeof VARIABLE_COST_NAMES)[number];

export type VariableCostsInput = MetricsInput & {
  costFacts: readonly OrderCostFacts[];
};

// The one place that computes the numbers (spec m1-metrics-engine.md, T-25).
// Every screen, report, alert and AI answer reads from here and never recalculates.

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Cost and profit need M4 inputs, so M1 returns them as unavailable, never 0 (Q-ENG-1). */
const NOT_ENTERED: Unavailable = { value: null, reason: 'notEntered' };

/** A cancelled or returned order ended without a sale (Q-ENG-4). */
export const isEndedOrder = (status: string) =>
  status === 'cancelled' || status === 'returned';

/** A cancelled order, the status the Sales overview and the attention strip count (Q-SAL-1). */
export const isCancelledOrder = (status: string) => status === 'cancelled';

/** A returned order, the status the manual and import outcome rules tell apart. */
export const isReturnedOrder = (status: string) => status === 'returned';

/** A valid order is neither cancelled nor returned; in-progress orders count (Q-ENG-4). */
export const isValidOrder = (order: OrderRecord) => !isEndedOrder(order.status);

const assertWholeVnd = (order: OrderRecord) => {
  for (const line of order.lines) {
    const amounts = [line.quantity, line.price, line.discount];
    if (!amounts.every(Number.isSafeInteger)) {
      throw new RangeError(
        `Order ${order.id} has an amount that is not whole VND`,
      );
    }
  }
};

const assertRange = ({ from, to }: DateRange) => {
  if (!PLAIN_DATE.test(from) || !PLAIN_DATE.test(to) || from > to) {
    throw new RangeError(`Invalid date range: ${from} to ${to}`);
  }
};

/** Order value = the sum of its lines, each quantity x price - discount (Q-ENG-4). */
const orderValue = (order: OrderRecord) =>
  order.lines.reduce(
    (sum, line) => sum + line.quantity * line.price - line.discount,
    0,
  );

/**
 * Order count and net revenue for one Business, range and set of shops (Q-ENG-2, Q-ENG-4).
 * Order count includes cancelled and returned orders; net revenue counts only valid orders.
 * Call it again with the previous range and pass both to `compareMetrics`.
 */
export const computeMetrics = ({
  scope,
  range,
  shopIds,
  orders,
}: MetricsInput): Metrics => {
  const { businessId } = businessScopeSchema.parse(scope);
  assertRange(range);
  const shops = shopIds ? new Set(shopIds) : null;

  // No shop selected: nothing is entered for the orders yet (Q-FLT-3, Q-ENG-6).
  if (shops?.size === 0) {
    return {
      orderCount: NOT_ENTERED,
      netRevenue: NOT_ENTERED,
      cost: NOT_ENTERED,
      profit: NOT_ENTERED,
    };
  }

  let orderCount = 0;
  let netRevenue = 0;
  for (const order of orders) {
    // Fail closed, as the tenant query helper does (Q-FND-2).
    if (order.businessId !== businessId) {
      throw new Error(`Order ${order.id} belongs to another Business`);
    }
    if (order.date < range.from || order.date > range.to) continue;
    if (shops && !shops.has(order.shopId)) continue;

    assertWholeVnd(order);
    orderCount++;
    if (isValidOrder(order)) netRevenue += orderValue(order);
  }
  if (!Number.isSafeInteger(netRevenue)) {
    throw new RangeError('Net revenue is too large to stay exact');
  }

  return { orderCount, netRevenue, cost: NOT_ENTERED, profit: NOT_ENTERED };
};

/** Current value, previous value and change for every metric. */
export const compareMetrics = (
  current: Metrics,
  previous: Metrics,
): MetricsComparison => {
  const compare = (name: MetricName) => ({
    current: current[name],
    previous: previous[name],
    change: computeChange({
      current: current[name],
      previous: previous[name],
      ...METRIC_CHANGE_RULES[name],
    }),
  });

  return {
    orderCount: compare('orderCount'),
    netRevenue: compare('netRevenue'),
    cost: compare('cost'),
    profit: compare('profit'),
  };
};

/**
 * The variable costs of the valid orders in the range, each with its estimated part (T-26,
 * Q-PRF-1). Each order's cost comes from `computeOrderCosts`. A cost that one order cannot
 * give makes the total "not available" with that reason, never 0 (Q-PRF-3).
 */
export const computeVariableCosts = ({
  scope,
  range,
  shopIds,
  orders,
  costFacts,
}: VariableCostsInput): Record<VariableCostName, CostTotal> => {
  const { businessId } = businessScopeSchema.parse(scope);
  assertRange(range);
  const shops = shopIds ? new Set(shopIds) : null;
  const factsById = new Map(costFacts.map(facts => [facts.orderId, facts]));

  const totals = Object.fromEntries(
    VARIABLE_COST_NAMES.map(name => [name, { value: 0, estimated: 0 }]),
  ) as Record<VariableCostName, { value: number; estimated: number }>;
  const missing: Partial<Record<VariableCostName, CostUnavailable>> = {};

  for (const order of orders) {
    if (order.businessId !== businessId) {
      throw new Error(`Order ${order.id} belongs to another Business`);
    }
    if (order.date < range.from || order.date > range.to) continue;
    if (shops && !shops.has(order.shopId)) continue;
    if (!isValidOrder(order)) continue;

    assertWholeVnd(order);
    const facts = factsById.get(order.id);
    const costs = computeOrderCosts({
      order: {
        value: orderValue(order),
        lineValues: order.lines.map(
          line => line.quantity * line.price - line.discount,
        ),
        manual: facts?.manual ?? false,
      },
      settlement: facts?.settlement ?? null,
      affiliate: facts?.affiliate ?? null,
      rates: facts?.rates ?? null,
      costOfGoods: facts?.costOfGoods,
    });

    for (const name of VARIABLE_COST_NAMES) {
      const cost = costs[name];
      if (cost.value === null) {
        missing[name] ??= cost;
        continue;
      }
      totals[name].value += cost.value;
      if (cost.basis === 'estimated') totals[name].estimated += cost.value;
    }
  }

  return Object.fromEntries(
    VARIABLE_COST_NAMES.map(name => [name, missing[name] ?? totals[name]]),
  ) as Record<VariableCostName, CostTotal>;
};

/**
 * One total of the variable costs, with its estimated part. A cost that is not available makes
 * the total not available, with the first reason, never 0 (Q-PRF-3).
 */
export const sumVariableCosts = (
  costs: Record<VariableCostName, CostTotal>,
): CostTotal => {
  let value = 0;
  let estimated = 0;
  for (const name of VARIABLE_COST_NAMES) {
    const cost = costs[name];
    if (cost.value === null) return cost;
    value += cost.value;
    estimated += cost.estimated;
  }
  return { value, estimated };
};
