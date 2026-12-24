import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, CHARGED_WEIGHT_COLUMN } from '@/constants';
import type { BusinessScope, FeeCheckPage, FeeCheckRow } from '@/types';
import {
  checkFeeDifference,
  checkShippingFee,
  computeOrderCosts,
  type CostRates,
  type FeeLine,
} from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import {
  costSetting,
  orderLine,
  salesOrder,
  settlementLine,
  shop,
  threshold,
} from './database/tables';
import { isAdmin } from './module-access';
import { feeThresholdsOf } from './thresholds';

// The fee check (T-144, spec m4-finance Q-FEE-1 to Q-FEE-3). Admin only. An order is checked when
// it is settled (a settlement row with status `settled`) and was not a failed delivery or a return.
// Actual fees are the signed settlement fees, turned into positive costs. The platform fee column
// includes the seller shipping fee (Q7), so the shipping part is taken out before comparing.

export class FeeCheckForbiddenError extends Error {
  constructor() {
    super('Only an Admin can open the fee check');
    this.name = 'FeeCheckForbiddenError';
  }
}

export type FeeCheckRange = { from: string; to: string };

export type FeeCheckPaging = { page: number; pageSize: number };

// Outcomes that are not checked: a failed delivery and a return or refund (T-144 design Q8).
const EXCLUDED_OUTCOMES = ['failed_delivery', 'return_refund'] as const;

const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const addOneDay = (day: string) => {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
};

const lineValueOf = (unitPrice: number, quantity: number, discount: number) =>
  unitPrice * quantity - discount;

const keyOf = (shopId: string, platformOrderId: string) =>
  `${shopId}:${platformOrderId}`;

// The charged weight from the settlement rows' raw columns: the first readable value, or null.
const chargedWeightOf = (rows: readonly { raw: unknown }[]): number | null => {
  for (const row of rows) {
    const raw = row.raw as Record<string, unknown> | null;
    const value = raw?.[CHARGED_WEIGHT_COLUMN];
    if (value === undefined || value === null || value === '') continue;
    const kg = Number(String(value).replace(',', '.'));
    if (Number.isFinite(kg)) return kg;
  }
  return null;
};

const sumOf = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

const ratesOf = (row: typeof costSetting.$inferSelect): CostRates => ({
  totalRate: row.totalRate ?? null,
  split:
    row.splitPlatformFeeRate == null
      ? null
      : {
          platformFeeRate: row.splitPlatformFeeRate,
          transactionFeeRate: row.splitTransactionFeeRate ?? 0,
          transactionFeeFixed: row.splitTransactionFeeFixed ?? 0,
          otherFeeRate: row.splitOtherFeeRate ?? 0,
        },
  shippingPerOrder: row.shippingPerOrder ?? null,
  packagingPerOrder: row.packagingPerOrder ?? null,
});

// The fee lines for one order: actual against expected, in positive VND (a cost).
const feeLinesOf = (
  rates: CostRates,
  orderValue: number,
  lineValues: readonly number[],
  settled: { platformFee: number; transactionFee: number; shippingFee: number },
): FeeLine[] | null => {
  const expected = computeOrderCosts({
    order: { value: orderValue, lineValues, manual: false },
    settlement: null,
    affiliate: null,
    rates,
  });
  const expectedPlatform = expected.platformFee.value;
  if (expectedPlatform === null) return null;

  // The platform column includes the seller shipping fee (Q7): take the shipping part out.
  const actualPlatform = -(settled.platformFee - settled.shippingFee);
  const actualTransaction = -settled.transactionFee;

  if (rates.split) {
    const expectedTransaction = expected.transactionFee.value;
    if (expectedTransaction === null) return null;
    return [
      { name: 'platform', expected: expectedPlatform, actual: actualPlatform },
      {
        name: 'transaction',
        expected: expectedTransaction,
        actual: actualTransaction,
      },
    ];
  }
  // Total-rate mode: the one rate covers the platform and transaction fees together.
  return [
    {
      name: 'platform',
      expected: expectedPlatform,
      actual: actualPlatform + actualTransaction,
    },
  ];
};

const topLineOf = (lines: readonly FeeLine[]) =>
  lines.reduce((top, line) =>
    Math.abs(line.actual - line.expected) > Math.abs(top.actual - top.expected)
      ? line
      : top,
  ).name;

/** The fee check for a period: the flagged orders of the Business (Admin only). */
export const loadFeeCheck = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: FeeCheckRange,
  paging: FeeCheckPaging,
): Promise<FeeCheckPage> => {
  return withBusiness(db, scope, async context => {
    if (!(await isAdmin(context))) throw new FeeCheckForbiddenError();
    const { tx, businessId } = context;

    // Read after the Admin check, so a person without the role gets nothing from this query.
    const [thresholdRow] = await tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, businessId));
    const thresholds = feeThresholdsOf(thresholdRow);

    const orders = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        platformOrderId: salesOrder.platformOrderId,
        outcome: salesOrder.outcome,
        platform: shop.platformCode,
      })
      .from(salesOrder)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          gte(salesOrder.orderTime, dayStart(range.from)),
          lt(salesOrder.orderTime, dayStart(addOneDay(range.to))),
          eq(salesOrder.status, 'completed'),
        ),
      );
    const checked = orders.filter(
      order =>
        !(EXCLUDED_OUTCOMES as readonly string[]).includes(order.outcome),
    );
    if (checked.length === 0)
      return {
        ...range,
        rows: [],
        total: 0,
        unavailable: 0,
        paging: {
          page: 1,
          pageSize: paging.pageSize,
          pageCount: 1,
          total: 0,
          from: 0,
          to: 0,
        },
      };

    const lines = await tx
      .select()
      .from(orderLine)
      .where(
        and(
          eq(orderLine.businessId, businessId),
          inArray(
            orderLine.salesOrderId,
            checked.map(order => order.id),
          ),
        ),
      );

    const settlements = await tx
      .select()
      .from(settlementLine)
      .where(
        and(
          eq(settlementLine.businessId, businessId),
          eq(settlementLine.settlementStatus, 'settled'),
          inArray(settlementLine.shopId, [
            ...new Set(checked.map(order => order.shopId)),
          ]),
        ),
      );

    const costRows = await tx
      .select()
      .from(costSetting)
      .where(eq(costSetting.businessId, businessId));
    const ratesByPlatform = new Map(
      costRows.map(row => [row.platform, ratesOf(row)]),
    );

    const linesByOrder = new Map<string, typeof lines>();
    for (const line of lines) {
      linesByOrder.set(line.salesOrderId, [
        ...(linesByOrder.get(line.salesOrderId) ?? []),
        line,
      ]);
    }

    const rows: FeeCheckRow[] = [];
    // Settled orders that cannot be checked because no fee rate is configured.
    let unavailable = 0;
    for (const order of checked) {
      const orderLines = linesByOrder.get(order.id) ?? [];
      const rates = ratesByPlatform.get(order.platform);
      const settledRows = settlements.filter(
        row =>
          keyOf(row.shopId, row.platformOrderId ?? '') ===
          keyOf(order.shopId, order.platformOrderId),
      );
      if (orderLines.length === 0 || settledRows.length === 0) continue;
      if (!rates) {
        unavailable += 1;
        continue;
      }
      // Without a fee rate the fee check is not available; the shipping check still runs on its own
      // rate, so the order is skipped only when there is no shipping rate either (T-144 review).
      const hasFeeRate = rates.totalRate != null || rates.split != null;
      if (!hasFeeRate) {
        unavailable += 1;
        if (rates.shippingPerOrder == null) continue;
      }

      const lineValues = orderLines.map(line =>
        lineValueOf(line.unitPrice, line.quantity, line.discount),
      );
      const orderValue = sumOf(lineValues);
      // A blank fee cell is unknown, never 0: such an order is not compared (T-144 review).
      // A blank shipping cell is unknown too: the platform column includes that part (Q7).
      const hasBlankFee = settledRows.some(
        row =>
          row.platformFee == null ||
          row.transactionFee == null ||
          row.shippingFee == null,
      );
      const settled = {
        platformFee: sumOf(settledRows.map(row => row.platformFee ?? 0)),
        transactionFee: sumOf(settledRows.map(row => row.transactionFee ?? 0)),
        shippingFee: sumOf(settledRows.map(row => row.shippingFee ?? 0)),
      };

      const feeLines =
        hasBlankFee || !hasFeeRate
          ? null
          : feeLinesOf(rates, orderValue, lineValues, settled);
      if (feeLines) {
        const fee = checkFeeDifference({
          orderValue,
          lines: feeLines,
          tolerancePoints: thresholds.tolerancePoints,
          toleranceVnd: thresholds.toleranceVnd,
        });
        if (fee.flagged)
          rows.push({
            platformOrderId: order.platformOrderId,
            platform: order.platform,
            check: 'fee',
            expected: fee.expected,
            actual: fee.actual,
            difference: fee.difference,
            topLine: topLineOf(feeLines),
            weightKg: null,
          });
      }

      const hasBlankShipping = settledRows.some(row => row.shippingFee == null);
      if (rates.shippingPerOrder != null && !hasBlankShipping) {
        const charged = -settled.shippingFee;
        const shipping = checkShippingFee({
          charged,
          rate: rates.shippingPerOrder,
          toleranceVnd: thresholds.toleranceVnd,
          weightKg: chargedWeightOf(settledRows),
        });
        if (shipping.flagged)
          rows.push({
            platformOrderId: order.platformOrderId,
            platform: order.platform,
            check: 'shipping',
            expected: rates.shippingPerOrder,
            actual: charged,
            difference: shipping.excess,
            topLine: 'shipping',
            weightKg: shipping.weightKg,
          });
      }
    }

    const total = rows.length;
    const pageCount = Math.max(1, Math.ceil(total / paging.pageSize));
    const page = Math.min(Math.max(1, paging.page), pageCount);
    const offset = (page - 1) * paging.pageSize;
    const shown = Math.max(0, Math.min(paging.pageSize, total - offset));
    return {
      ...range,
      rows: rows.slice(offset, offset + paging.pageSize),
      total,
      unavailable,
      paging: {
        page,
        pageSize: paging.pageSize,
        pageCount,
        total,
        from: total === 0 ? 0 : offset + 1,
        to: total === 0 ? 0 : offset + shown,
      },
    };
  });
};
