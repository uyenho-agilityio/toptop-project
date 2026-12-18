import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import type { CostRates, CostValue, OrderCostFacts } from '@/utils';
import {
  computeVariableCosts,
  type CostTotal,
  type VariableCostName,
} from '@/utils';
import type { BusinessScope, DateRange } from '@/types';
import { MANUAL_ENTRY_SOURCE_CODE } from '@/constants';
import { loadOrderRecords } from './orders';
import { withBusiness, type TenantDatabase } from './database';
import {
  affiliateLine,
  costSetting,
  orderLine,
  salesOrder,
  settlementLine,
  shop,
  stockMovement,
} from './database/tables';

// The variable costs of the Business in a range (T-26): reads the orders, their settlement and
// affiliate lines, and the Business's rates, then hands them to the engine. Every read runs
// inside `withBusiness`, so RLS and the Business filter apply.

type SettledKey = string;
const keyOf = (shopId: string, platformOrderId: string): SettledKey =>
  `${shopId}:${platformOrderId}`;

export const loadVariableCosts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  input: DateRange & { shopIds: readonly string[] },
): Promise<Record<VariableCostName, CostTotal>> => {
  const { from, to, shopIds } = input;
  const orders = await loadOrderRecords(db, scope, { from, to, shopIds });
  const orderIds = orders.map(order => order.id);

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    if (orderIds.length === 0) {
      return computeVariableCosts({
        scope,
        range: { from, to },
        orders,
        costFacts: [],
      });
    }

    const headers = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        platformOrderId: salesOrder.platformOrderId,
        sourceCode: salesOrder.sourceCode,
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
          inArray(salesOrder.id, orderIds),
        ),
      );

    const settlements = await tx
      .select({
        shopId: settlementLine.shopId,
        platformOrderId: settlementLine.platformOrderId,
        platformFee: sql<string>`coalesce(sum(${settlementLine.platformFee}), 0)`,
        transactionFee: sql<string>`coalesce(sum(${settlementLine.transactionFee}), 0)`,
        shippingFee: sql<string>`coalesce(sum(${settlementLine.shippingFee}), 0)`,
        withheldTax: sql<string>`coalesce(sum(${settlementLine.withheldTax}), 0)`,
      })
      .from(settlementLine)
      .where(
        and(
          eq(settlementLine.businessId, businessId),
          eq(settlementLine.settlementStatus, 'settled'),
          inArray(settlementLine.shopId, [...shopIds]),
        ),
      )
      .groupBy(settlementLine.shopId, settlementLine.platformOrderId);

    const affiliates = await tx
      .select({
        shopId: affiliateLine.shopId,
        platformOrderId: affiliateLine.platformOrderId,
        commission: sql<string>`coalesce(sum(${affiliateLine.commissionActual}), 0)`,
      })
      .from(affiliateLine)
      .where(
        and(
          eq(affiliateLine.businessId, businessId),
          inArray(affiliateLine.shopId, [...shopIds]),
        ),
      )
      .groupBy(affiliateLine.shopId, affiliateLine.platformOrderId);

    const rateRows = await tx
      .select()
      .from(costSetting)
      .where(eq(costSetting.businessId, businessId));

    const settledBy = new Map(
      settlements
        .filter(row => row.platformOrderId !== null)
        .map(row => [keyOf(row.shopId, row.platformOrderId ?? ''), row]),
    );
    const affiliateBy = new Map(
      affiliates.map(row => [keyOf(row.shopId, row.platformOrderId), row]),
    );
    const ratesBy = new Map<string, CostRates>(
      rateRows.map(row => [
        row.platform,
        {
          totalRate: row.totalRate,
          split:
            row.splitPlatformFeeRate === null
              ? null
              : {
                  platformFeeRate: row.splitPlatformFeeRate,
                  transactionFeeRate: row.splitTransactionFeeRate ?? 0,
                  transactionFeeFixed: row.splitTransactionFeeFixed ?? 0,
                  otherFeeRate: row.splitOtherFeeRate ?? 0,
                },
          shippingPerOrder: row.shippingPerOrder,
          packagingPerOrder: row.packagingPerOrder,
        },
      ]),
    );

    // Cost of goods per order (T-27): the lot costs of the units it sold. One unit with no cost
    // makes the whole order's cost of goods "no cost", never a partial sum.
    const cogsRows = await tx
      .select({
        salesOrderId: orderLine.salesOrderId,
        movements: sql<string>`count(${stockMovement.id})`,
        priced: sql<string>`count(${stockMovement.value})`,
        total: sql<string>`coalesce(sum(${stockMovement.value}), 0)`,
      })
      .from(stockMovement)
      .innerJoin(
        orderLine,
        and(
          eq(orderLine.businessId, stockMovement.businessId),
          eq(orderLine.id, stockMovement.orderLineId),
        ),
      )
      .where(
        and(
          eq(stockMovement.businessId, businessId),
          eq(stockMovement.movementType, 'sale'),
          inArray(orderLine.salesOrderId, orderIds),
        ),
      )
      .groupBy(orderLine.salesOrderId);
    const cogsBy = new Map(cogsRows.map(row => [row.salesOrderId, row]));

    const costFacts: OrderCostFacts[] = headers.map(header => {
      const cogs = cogsBy.get(header.id);
      const costOfGoods: CostValue =
        !cogs ||
        Number(cogs.movements) === 0 ||
        Number(cogs.priced) < Number(cogs.movements)
          ? { value: null, reason: 'noCost' }
          : { value: Number(cogs.total), basis: 'actual' };
      const key = keyOf(header.shopId, header.platformOrderId);
      const settled = settledBy.get(key);
      const affiliate = affiliateBy.get(key);
      return {
        orderId: header.id,
        manual: header.sourceCode === MANUAL_ENTRY_SOURCE_CODE,
        settlement: settled
          ? {
              platformFee: Number(settled.platformFee),
              transactionFee: Number(settled.transactionFee),
              shippingFee: Number(settled.shippingFee),
              withheldTax: Number(settled.withheldTax),
            }
          : null,
        affiliate: affiliate
          ? { commissionActual: Number(affiliate.commission) }
          : null,
        rates: ratesBy.get(header.platform) ?? null,
        costOfGoods,
      };
    });

    return computeVariableCosts({
      scope,
      range: { from, to },
      orders,
      costFacts,
    });
  });
};
