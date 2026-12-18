import { isCancelledOrder, isReturnedOrder } from './metrics';
import type {
  OrderLineRecord,
  SalesOverviewOrder,
  SalesOverviewSummary,
} from '@/types';

// The Sales overview figures (spec m4-sales.md, Q-SAL-1 and Q-SAL-3). Pure: it reads the
// orders it is given and never queries. Value = quantity x price - discount (Q-ENG-4).
// Net revenue = gross - cancelled value - returned value, the same as the valid orders.

const lineValue = (line: OrderLineRecord) =>
  line.quantity * line.price - line.discount;

const orderValue = (order: SalesOverviewOrder) =>
  order.lines.reduce((sum, line) => sum + lineValue(line), 0);

/** A count over the placed orders; null when there are no placed orders. */
const rateOf = (count: number, total: number) =>
  total === 0 ? null : count / total;

const sumWhere = (
  orders: SalesOverviewOrder[],
  test: (status: string) => boolean,
) =>
  orders
    .filter(order => test(order.status))
    .reduce((sum, order) => sum + orderValue(order), 0);

const countWhere = (
  orders: SalesOverviewOrder[],
  test: (order: SalesOverviewOrder) => boolean,
) => orders.filter(test).length;

/** The Sales overview figures for one period, from the placed orders in it. */
export const summarizeSalesOverview = (
  orders: SalesOverviewOrder[],
): SalesOverviewSummary => {
  const totalOrders = orders.length;
  const grossSales = orders.reduce((sum, order) => sum + orderValue(order), 0);
  const cancelledValue = sumWhere(orders, isCancelledOrder);
  const returnedValue = sumWhere(orders, isReturnedOrder);
  const completedOrders = countWhere(
    orders,
    order => order.status === 'completed',
  );
  const cancelledOrders = countWhere(orders, order =>
    isCancelledOrder(order.status),
  );
  const returnedOrders = countWhere(orders, order =>
    isReturnedOrder(order.status),
  );
  const outcomeCount = (outcome: string) =>
    countWhere(orders, order => order.outcome === outcome);

  return {
    totalOrders,
    completedOrders,
    cancelledOrders,
    returnedOrders,
    grossSales,
    cancelledValue,
    returnedValue,
    netRevenue: grossSales - cancelledValue - returnedValue,
    averageOrderValue: rateOf(grossSales, totalOrders),
    completionRate: rateOf(completedOrders, totalOrders),
    cancellationRate: rateOf(cancelledOrders, totalOrders),
    returnRate: rateOf(returnedOrders, totalOrders),
    outcomes: {
      buyerCancel: outcomeCount('buyer_cancel'),
      sellerCancel: outcomeCount('seller_cancel'),
      failedDelivery: outcomeCount('failed_delivery'),
      returnRefund: outcomeCount('return_refund'),
      unclassified: outcomeCount('unclassified'),
      buyerCancelRate: rateOf(outcomeCount('buyer_cancel'), totalOrders),
      sellerCancelRate: rateOf(outcomeCount('seller_cancel'), totalOrders),
      failedDeliveryRate: rateOf(outcomeCount('failed_delivery'), totalOrders),
      returnRefundRate: rateOf(outcomeCount('return_refund'), totalOrders),
    },
  };
};
