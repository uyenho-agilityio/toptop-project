import {
  PROVINCE_MIN_ORDERS,
  type OrderOutcome,
  type PaymentMethod,
  type ProvincePaymentFilter,
} from '@/constants';
import { toProvinceUnit } from './province';

// One TikTok Shop order of the period, as the province page reads it (T-140). `province` is
// the recipient province as written, or null when the order has none. `returnCost` is null
// when the cost is not known yet; an unknown cost is never counted as 0.
export type ProvinceOrderRow = {
  province: string | null;
  outcome: OrderOutcome;
  paymentMethod: PaymentMethod;
  returnCost: number | null;
};

// One province of the page. Every rate is a fraction of the province's orders in the chosen
// payment filter. The COD and Prepaid failed-delivery rates are split by payment, and the
// split of the other payment is null when a filter is set.
export type ProvinceSummaryRow = {
  province: string | null;
  isUnknown: boolean;
  orders: number;
  failedDeliveryRate: number;
  failedDeliveryRateCod: number | null;
  failedDeliveryRatePrepaid: number | null;
  returnRate: number;
  /** Order counts behind the COD and Prepaid rates, shown next to them. */
  failedDeliveryCountCod: number;
  codOrders: number;
  failedDeliveryCountPrepaid: number;
  prepaidOrders: number;
  /** Return and refund orders of the filter, shown next to the return rate. */
  returnCount: number;
  returnCost: number | null;
  /** Orders the return cost applies to (returns and failed deliveries). */
  returnCostOrders: number;
  returnCostMissingOrders: number;
  littleData: boolean;
  /** Position on the page, from 1; null for the unknown row. */
  rank: number | null;
};

// Return cost applies to a return or refund and to a failed delivery, not to a buyer cancel
// before shipping (intent Q4).
const RETURN_COST_OUTCOMES: readonly OrderOutcome[] = [
  'return_refund',
  'failed_delivery',
];

const provinceKey = (province: string | null) => {
  const text = province?.trim() ?? '';
  return text === '' ? null : toProvinceUnit(text);
};

const ratio = (count: number, total: number) =>
  total === 0 ? 0 : count / total;

const shareOf = (count: number, total: number) =>
  total === 0 ? null : count / total;

const countOutcome = (rows: ProvinceOrderRow[], outcome: OrderOutcome) =>
  rows.filter(row => row.outcome === outcome).length;

const summarize = (
  province: string | null,
  scoped: ProvinceOrderRow[],
  payment: ProvincePaymentFilter,
): ProvinceSummaryRow => {
  const orders = scoped.length;
  const cod = scoped.filter(row => row.paymentMethod === 'cod');
  const prepaid = scoped.filter(row => row.paymentMethod === 'prepaid');
  const costRows = scoped.filter(row =>
    RETURN_COST_OUTCOMES.includes(row.outcome),
  );
  const missingOrders = costRows.filter(row => row.returnCost === null).length;

  return {
    province,
    isUnknown: province === null,
    orders,
    failedDeliveryRate: ratio(countOutcome(scoped, 'failed_delivery'), orders),
    failedDeliveryRateCod:
      payment === 'prepaid'
        ? null
        : shareOf(countOutcome(cod, 'failed_delivery'), cod.length),
    failedDeliveryRatePrepaid:
      payment === 'cod'
        ? null
        : shareOf(countOutcome(prepaid, 'failed_delivery'), prepaid.length),
    returnRate: ratio(countOutcome(scoped, 'return_refund'), orders),
    failedDeliveryCountCod: countOutcome(cod, 'failed_delivery'),
    codOrders: cod.length,
    failedDeliveryCountPrepaid: countOutcome(prepaid, 'failed_delivery'),
    prepaidOrders: prepaid.length,
    returnCount: countOutcome(scoped, 'return_refund'),
    returnCost:
      missingOrders === 0
        ? costRows.reduce((sum, row) => sum + (row.returnCost ?? 0), 0)
        : null,
    returnCostOrders: costRows.length,
    returnCostMissingOrders: missingOrders,
    littleData: orders < PROVINCE_MIN_ORDERS,
    rank: null,
  };
};

// The province summary of the period (spec m4-sales.md, Q-SAL-6). Provinces with 20 or more
// orders come first, highest failed-delivery rate first; then the little-data provinces, most
// orders first. Every known province is numbered from 1 in that order; the "Province unknown"
// row (null) comes last with no number.
export const summarizeProvinces = (
  rows: ProvinceOrderRow[],
  payment: ProvincePaymentFilter,
): ProvinceSummaryRow[] => {
  const groups = new Map<string | null, ProvinceOrderRow[]>();
  for (const row of rows) {
    const key = provinceKey(row.province);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const summaries = [...groups].flatMap(([province, all]) => {
    const scoped =
      payment === 'all'
        ? all
        : all.filter(row => row.paymentMethod === payment);
    return scoped.length === 0 ? [] : [summarize(province, scoped, payment)];
  });

  const known = summaries.filter(row => !row.isUnknown);
  const ranked = known
    .filter(row => !row.littleData)
    .sort(
      (a, b) =>
        b.failedDeliveryRate - a.failedDeliveryRate ||
        b.orders - a.orders ||
        (a.province ?? '').localeCompare(b.province ?? '', 'vi'),
    );
  const littleData = known
    .filter(row => row.littleData)
    .sort((a, b) => b.orders - a.orders);
  const numbered = [...ranked, ...littleData].map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
  const unknown = summaries.filter(row => row.isUnknown);

  return [...numbered, ...unknown];
};
