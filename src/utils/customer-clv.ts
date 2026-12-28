import { CLV_MIN_KEYED_DAYS } from '@/constants';

// Customer lifetime value estimate per platform (T-151, spec m4-customers Q-CUS-6). Pure: the
// server passes the valid keyed orders of one platform, already filtered, and the period end.
// A year is 365 days.

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_DAYS = 365;

export type ClvOrder = {
  buyerKey: string;
  orderTime: Date;
  value: number;
};

export type ClvInputs = {
  averageOrderValue: number;
  buyers: number;
  ordersPerBuyerPerYear: number;
  lifetimeYears: number;
  keyedDays: number;
};

export type ClvEstimate =
  | { available: true; value: number; inputs: ClvInputs }
  | {
      available: false;
      reason: 'short-history' | 'no-repeat-buyers';
      keyedDays: number;
    };

export const estimateClv = (
  orders: ClvOrder[],
  periodEnd: Date,
): ClvEstimate => {
  if (orders.length === 0)
    return { available: false, reason: 'short-history', keyedDays: 0 };
  const firstAt = Math.min(...orders.map(row => row.orderTime.getTime()));
  const keyedDays = Math.floor((periodEnd.getTime() - firstAt) / DAY_MS);
  if (keyedDays < CLV_MIN_KEYED_DAYS)
    return { available: false, reason: 'short-history', keyedDays };

  const span = new Map<
    string,
    { first: number; last: number; count: number }
  >();
  orders.forEach(row => {
    const time = row.orderTime.getTime();
    const current = span.get(row.buyerKey);
    span.set(row.buyerKey, {
      first: Math.min(current?.first ?? time, time),
      last: Math.max(current?.last ?? time, time),
      count: (current?.count ?? 0) + 1,
    });
  });
  const repeat = [...span.values()].filter(buyer => buyer.count >= 2);
  if (repeat.length === 0)
    return { available: false, reason: 'no-repeat-buyers', keyedDays };

  const lifetimeDays =
    repeat.reduce(
      (sum, buyer) => sum + (buyer.last - buyer.first) / DAY_MS,
      0,
    ) / repeat.length;
  const lifetimeYears = lifetimeDays / YEAR_DAYS;
  const buyers = span.size;
  const spanYears = keyedDays / YEAR_DAYS;
  const averageOrderValue =
    orders.reduce((sum, row) => sum + row.value, 0) / orders.length;
  const ordersPerBuyerPerYear = orders.length / buyers / spanYears;
  return {
    available: true,
    value: averageOrderValue * ordersPerBuyerPerYear * lifetimeYears,
    inputs: {
      averageOrderValue,
      buyers,
      ordersPerBuyerPerYear,
      lifetimeYears,
      keyedDays,
    },
  };
};
