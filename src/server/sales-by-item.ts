import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, LISTING_STATUS_LINKED } from '@/constants';
import type { BusinessScope, SalesByItemPage, SalesByItemRow } from '@/types';
import {
  addDays,
  computeOrderCosts,
  type CostRates,
  type CostValue,
  itemProfit,
  type ListingLink,
  splitByLine,
  platformComparison,
  type PlatformFigures,
  UNLINKED_ITEM_NAME,
} from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  affiliateLine,
  costSetting,
  listing,
  listingComponent,
  orderLine,
  product,
  salesOrder,
  settlementLine,
  shop,
  sku,
  stockMovement,
} from './database/tables';
import { isBusinessPermitted } from './permissions';

// The Platforms tab read (T-50): sales grouped by inventory item (design-t50.md round 5).
// Per order, costs come from the settlement and affiliate files when they exist, else from the
// Admin's rates (computeOrderCosts, spec Q-PRF-2). Each order cost is split over its lines by
// line value (splitByLine). Cost of goods is the stock sale value of each item (T-27).
// Revenue counts valid orders only; a return or failed delivery carries its return cost only
// (spec Q-PRF-5). Ad spend is not in this read yet and the profit is labelled "before ads".

export type SalesByItemRange = { from: string; to: string };

export type SalesByItemFilters = { platform?: string; shop?: string };

export class SalesByItemForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'SalesByItemForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const lineValueOf = (unitPrice: number, quantity: number, discount: number) =>
  unitPrice * quantity - discount;

const keyOf = (shopId: string, platformOrderId: string) =>
  `${shopId}:${platformOrderId}`;

// Splits one amount over its weights. A zero total gives the last line the whole amount,
// so no line divides by zero and the total never drifts.
const shareOf = (total: number, weights: readonly number[]) => {
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  if (sum === 0) {
    return weights.map((_, index) =>
      index === weights.length - 1 ? total : 0,
    );
  }
  return splitByLine(total, weights);
};

// Null when any part is not known yet: a sum is never shown as if it were complete.
const sumOrNull = (values: readonly (number | null)[]) =>
  values.some(value => value === null)
    ? null
    : values.reduce<number>((acc, value) => acc + (value ?? 0), 0);

const valueOf = (cost: CostValue) => cost.value;

export const loadSalesByItem = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: SalesByItemRange,
  filters: SalesByItemFilters,
): Promise<SalesByItemPage> => {
  // The grant is read outside the transaction, as the Sales overview does (T-48).
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new SalesByItemForbiddenError();

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    const orders = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        platformOrderId: salesOrder.platformOrderId,
        status: salesOrder.status,
        outcome: salesOrder.outcome,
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
          gte(salesOrder.orderTime, dayStart(range.from)),
          lt(salesOrder.orderTime, dayStart(addDays(range.to, 1))),
          filters.platform
            ? eq(shop.platformCode, filters.platform)
            : undefined,
          filters.shop ? eq(salesOrder.shopId, filters.shop) : undefined,
        ),
      );
    if (orders.length === 0) return { items: [], platforms: [] };
    const orderIds = orders.map(order => order.id);
    const shopIds = [...new Set(orders.map(order => order.shopId))];

    // Line order fixes the remainder of each split (splitByLine gives it to the last line).
    const lines = await tx
      .select({
        id: orderLine.id,
        salesOrderId: orderLine.salesOrderId,
        sku: orderLine.sku,
        quantity: orderLine.quantity,
        unitPrice: orderLine.unitPrice,
        discount: orderLine.discount,
      })
      .from(orderLine)
      .where(
        and(
          eq(orderLine.businessId, businessId),
          inArray(orderLine.salesOrderId, orderIds),
        ),
      )
      .orderBy(orderLine.salesOrderId, orderLine.lineNo);
    const lineIds = lines.map(line => line.id);

    const listingRows = await tx
      .select({
        id: listing.id,
        platformSkuId: listing.platformSkuId,
        shopId: listing.shopId,
        status: listing.status,
      })
      .from(listing)
      .where(
        and(
          eq(listing.businessId, businessId),
          inArray(listing.shopId, shopIds),
        ),
      );

    const components = listingRows.length
      ? await tx
          .select({
            listingId: listingComponent.listingId,
            skuId: listingComponent.skuId,
            quantity: listingComponent.quantity,
            code: sku.code,
            productName: product.name,
          })
          .from(listingComponent)
          .innerJoin(
            sku,
            and(
              eq(sku.businessId, listingComponent.businessId),
              eq(sku.id, listingComponent.skuId),
            ),
          )
          .innerJoin(
            product,
            and(
              eq(product.businessId, sku.businessId),
              eq(product.id, sku.productId),
            ),
          )
          .where(
            and(
              eq(listingComponent.businessId, businessId),
              inArray(
                listingComponent.listingId,
                listingRows.map(row => row.id),
              ),
            ),
          )
      : [];

    const settlements = await tx
      .select({
        shopId: settlementLine.shopId,
        platformOrderId: settlementLine.platformOrderId,
        netAmount: settlementLine.netAmount,
        platformFee: settlementLine.platformFee,
        transactionFee: settlementLine.transactionFee,
        shippingFee: settlementLine.shippingFee,
        withheldTax: settlementLine.withheldTax,
      })
      .from(settlementLine)
      .where(
        and(
          eq(settlementLine.businessId, businessId),
          eq(settlementLine.settlementStatus, 'settled'),
          inArray(settlementLine.shopId, shopIds),
        ),
      );

    const affiliates = await tx
      .select({
        shopId: affiliateLine.shopId,
        platformOrderId: affiliateLine.platformOrderId,
        commissionActual: affiliateLine.commissionActual,
      })
      .from(affiliateLine)
      .where(
        and(
          eq(affiliateLine.businessId, businessId),
          inArray(affiliateLine.shopId, shopIds),
        ),
      );

    const rateRows = await tx
      .select()
      .from(costSetting)
      .where(eq(costSetting.businessId, businessId));

    const movements = lineIds.length
      ? await tx
          .select({
            orderLineId: stockMovement.orderLineId,
            skuId: stockMovement.skuId,
            value: stockMovement.value,
          })
          .from(stockMovement)
          .where(
            and(
              eq(stockMovement.businessId, businessId),
              eq(stockMovement.movementType, 'sale'),
              inArray(stockMovement.orderLineId, lineIds),
            ),
          )
      : [];

    // A listing links a platform SKU of one shop to inventory items through its components
    // (the same rule as the stock deduction, order-stock.ts).
    const linkByShopSku = new Map<string, ListingLink>(
      listingRows.map(row => [
        keyOf(row.shopId, row.platformSkuId),
        {
          platformSku: row.platformSkuId,
          linked: row.status === LISTING_STATUS_LINKED,
          components: components
            .filter(component => component.listingId === row.id)
            .map(component => ({
              itemId: component.skuId,
              itemName: `${component.productName} ${component.code}`,
              quantity: component.quantity,
            })),
        },
      ]),
    );

    const ratesByPlatform = new Map<string, CostRates>(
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

    // Stock sale value of each order line (T-27); a line with no sale movement has no cost.
    const cogsByLine = new Map<string, number>();
    for (const movement of movements) {
      if (movement.orderLineId === null || movement.value === null) continue;
      cogsByLine.set(
        movement.orderLineId,
        (cogsByLine.get(movement.orderLineId) ?? 0) - movement.value,
      );
    }
    // The per-platform figures for the comparison table (Q-SAL-5).
    const platformRows = new Map<string, Omit<PlatformFigures, 'platform'>>();
    const platformOf = (code: string) => {
      const existing = platformRows.get(code);
      if (existing) return existing;
      const created = {
        revenue: 0,
        orders: 0,
        cancelled: 0,
        returned: 0,
        failedDelivery: 0,
        platformFees: 0 as number | null,
        costOfGoods: 0 as number | null,
        returnCost: 0 as number | null,
      };
      platformRows.set(code, created);
      return created;
    };

    const linesByOrder = new Map<string, typeof lines>();
    for (const line of lines) {
      linesByOrder.set(line.salesOrderId, [
        ...(linesByOrder.get(line.salesOrderId) ?? []),
        line,
      ]);
    }

    type Accumulator = {
      itemName: string;
      units: number;
      revenue: number;
      platformFee: number | null;
      transactionFee: number | null;
      shipping: number | null;
      packaging: number | null;
      affiliate: number | null;
      returnCost: number | null;
    };
    const rows = new Map<string | null, Accumulator>();
    const rowFor = (itemId: string | null, itemName: string) => {
      const existing = rows.get(itemId);
      if (existing) return existing;
      const created: Accumulator = {
        itemName,
        units: 0,
        revenue: 0,
        platformFee: 0,
        transactionFee: 0,
        shipping: 0,
        packaging: 0,
        affiliate: 0,
        returnCost: 0,
      };
      rows.set(itemId, created);
      return created;
    };

    for (const order of orders) {
      const orderLines = linesByOrder.get(order.id) ?? [];
      if (orderLines.length === 0) continue;
      const lineValues = orderLines.map(line =>
        lineValueOf(line.unitPrice, line.quantity, line.discount),
      );
      const orderValue = lineValues.reduce((acc, value) => acc + value, 0);

      const key = keyOf(order.shopId, order.platformOrderId);
      const settledRows = settlements.filter(
        row => keyOf(row.shopId, row.platformOrderId ?? '') === key,
      );
      const settlement =
        settledRows.length === 0
          ? null
          : {
              platformFee: settledRows.reduce(
                (acc, row) => acc + (row.platformFee ?? 0),
                0,
              ),
              transactionFee: settledRows.reduce(
                (acc, row) => acc + (row.transactionFee ?? 0),
                0,
              ),
              shippingFee: settledRows.reduce(
                (acc, row) => acc + (row.shippingFee ?? 0),
                0,
              ),
              withheldTax: settledRows.reduce(
                (acc, row) => acc + (row.withheldTax ?? 0),
                0,
              ),
            };
      const affiliateRows = affiliates.filter(
        row => keyOf(row.shopId, row.platformOrderId) === key,
      );
      const affiliate =
        affiliateRows.length === 0
          ? null
          : {
              commissionActual: affiliateRows.reduce(
                (acc, row) => acc + (row.commissionActual ?? 0),
                0,
              ),
            };

      const costs = computeOrderCosts({
        order: {
          value: orderValue,
          lineValues,
          manual: order.sourceCode === 'manual_entry',
        },
        settlement,
        affiliate,
        rates: ratesByPlatform.get(order.platform) ?? null,
      });

      // Return cost: the settled total of a return or failed delivery, a cost when negative
      // (spec Q-PRF-5). A buyer cancel has no return cost.
      const isReturnOrder =
        order.outcome === 'return_refund' ||
        order.outcome === 'failed_delivery';
      const returnCostOrder: number | null = isReturnOrder
        ? settledRows.length === 0
          ? null
          : -settledRows.reduce((acc, row) => acc + (row.netAmount ?? 0), 0)
        : 0;

      // A valid sale is a completed order (the Sales overview uses the same status, Q-ENG-4).
      const isValid = order.status === 'completed';

      // A cancelled order carries no estimated fee; only a settlement can show a fee on it.
      const isCancelled =
        order.outcome === 'buyer_cancel' || order.outcome === 'seller_cancel';
      const chargesFees = !isCancelled || settledRows.length > 0;
      const feeOf = (cost: CostValue) => (chargesFees ? valueOf(cost) : 0);
      const orderCost = {
        platformFee: feeOf(costs.platformFee),
        transactionFee: feeOf(costs.transactionFee),
        shipping: feeOf(costs.shipping),
        packaging: feeOf(costs.packaging),
        affiliate: feeOf(costs.affiliate),
        returnCost: returnCostOrder,
      };

      const platformFigures = platformOf(order.platform);
      platformFigures.orders += 1;
      if (
        order.outcome === 'buyer_cancel' ||
        order.outcome === 'seller_cancel'
      ) {
        platformFigures.cancelled += 1;
      }
      if (order.outcome === 'return_refund') platformFigures.returned += 1;
      if (order.outcome === 'failed_delivery')
        platformFigures.failedDelivery += 1;
      if (isValid) platformFigures.revenue += orderValue;
      const addNullable = (current: number | null, value: number | null) =>
        current === null || value === null ? null : current + value;
      platformFigures.platformFees = addNullable(
        platformFigures.platformFees,
        orderCost.platformFee,
      );
      platformFigures.returnCost = addNullable(
        platformFigures.returnCost,
        orderCost.returnCost,
      );
      const orderCogs = isValid
        ? orderLines.reduce<number | null>(
            (acc, line) =>
              acc === null || !cogsByLine.has(line.id)
                ? null
                : acc + (cogsByLine.get(line.id) ?? 0),
            0,
          )
        : 0;
      platformFigures.costOfGoods = addNullable(
        platformFigures.costOfGoods,
        orderCogs,
      );

      // Only valid sales, returns and failed deliveries, or an order with a settlement, make
      // item figures. Other outcomes (unclassified, cancelled) are counted in the platform only.
      const hasItemFigures = isValid || isReturnOrder || settledRows.length > 0;
      if (!hasItemFigures) continue;

      orderLines.forEach((line, lineIndex) => {
        const link = linkByShopSku.get(keyOf(order.shopId, line.sku));
        const targets =
          link?.linked && link.components.length > 0
            ? link.components.map(component => ({
                itemId: component.itemId,
                itemName: component.itemName,
                units: line.quantity * component.quantity,
              }))
            : [
                {
                  itemId: null,
                  itemName: UNLINKED_ITEM_NAME,
                  units: line.quantity,
                },
              ];
        const weights = targets.map(target => target.units);

        // This line's part of an order amount, then split over the line's items by units.
        const partOf = (orderAmount: number | null) =>
          orderAmount === null
            ? null
            : shareOf(shareOf(orderAmount, lineValues)[lineIndex], weights);
        const revenuePart = isValid ? lineValues[lineIndex] : 0;
        const revenueParts = shareOf(revenuePart, weights);
        const partsByCost = {
          platformFee: partOf(orderCost.platformFee),
          transactionFee: partOf(orderCost.transactionFee),
          shipping: partOf(orderCost.shipping),
          packaging: partOf(orderCost.packaging),
          affiliate: partOf(orderCost.affiliate),
          returnCost: partOf(orderCost.returnCost),
        };

        targets.forEach((target, index) => {
          const row = rowFor(target.itemId, target.itemName);
          row.units += isValid ? target.units : 0;
          row.revenue += revenueParts[index];
          const add = (
            field:
              | 'platformFee'
              | 'transactionFee'
              | 'shipping'
              | 'packaging'
              | 'affiliate'
              | 'returnCost',
          ) => {
            const parts = partsByCost[field];
            const current = row[field];
            row[field] =
              parts === null || current === null
                ? null
                : current + parts[index];
          };
          add('platformFee');
          add('transactionFee');
          add('shipping');
          add('packaging');
          add('affiliate');
          add('returnCost');
        });
      });
    }

    // Cost of goods of each item: the stock sale value of its units (T-27). Units with no sale
    // movement leave the cost unknown.
    const lineIdSet = new Set(lineIds);
    const costBySku = new Map<string, number>();
    // A sale valued at 0 was made before the item had stock, so its cost is not known (T-50).
    const unknownCostSkus = new Set<string>();
    for (const movement of movements) {
      if (
        movement.orderLineId === null ||
        !lineIdSet.has(movement.orderLineId) ||
        movement.value === null
      ) {
        continue;
      }
      if (movement.value === 0) {
        unknownCostSkus.add(movement.skuId);
        continue;
      }
      costBySku.set(
        movement.skuId,
        (costBySku.get(movement.skuId) ?? 0) - movement.value,
      );
    }

    // An item with no units, no revenue and no cost (only cancelled orders) is not listed.
    const hasFigures = (row: Accumulator) =>
      row.units !== 0 ||
      row.revenue !== 0 ||
      [
        row.platformFee,
        row.transactionFee,
        row.shipping,
        row.packaging,
        row.affiliate,
        row.returnCost,
      ].some(value => value !== 0);

    const items: SalesByItemRow[] = [...rows.entries()]
      .filter(([, row]) => hasFigures(row))
      .map(([itemId, row]) => {
        const costOfGoods =
          itemId === null || unknownCostSkus.has(itemId)
            ? null
            : (costBySku.get(itemId) ?? null);
        const known = sumOrNull([
          row.platformFee,
          row.transactionFee,
          row.shipping,
          row.packaging,
          row.affiliate,
          row.returnCost,
          costOfGoods,
        ]);
        const result = itemProfit({
          revenue: row.revenue,
          platformFee: row.platformFee ?? 0,
          transactionFee: row.transactionFee ?? 0,
          shipping: row.shipping ?? 0,
          packaging: row.packaging ?? 0,
          affiliate: row.affiliate ?? 0,
          costOfGoods,
          returnCost: row.returnCost ?? 0,
        });
        return {
          itemId,
          itemName: row.itemName,
          units: row.units,
          revenue: row.revenue,
          platformFees: row.platformFee,
          costOfGoods,
          returnCost: row.returnCost,
          profit: known === null ? null : result.profit,
          margin: known === null ? null : result.margin,
          beforeAds: true,
        };
      });

    const platforms = platformComparison(
      [...platformRows.entries()].map(([platform, figures]) => ({
        platform,
        ...figures,
      })),
    );

    return {
      items: items.sort((a, b) => b.revenue - a.revenue),
      platforms,
    };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The Platforms tab read for the signed-in person's Business. */
export const loadSalesByItemForUser = (
  userId: string,
  range: SalesByItemRange,
  filters: SalesByItemFilters,
): Promise<SalesByItemPage> =>
  withDb(async db =>
    loadSalesByItem(db, await invitationScopeFor(db, userId), range, filters),
  );
