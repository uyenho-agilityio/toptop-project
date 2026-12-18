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
