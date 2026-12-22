import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, LISTING_STATUS_LINKED } from '@/constants';
import type { BusinessScope } from '@/types';
import {
  addDays,
  itemProfit,
  splitByLine,
  UNLINKED_ITEM_NAME,
  type ListingLink,
} from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import {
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
// Revenue and platform fees follow each line; the fee of an order is split over its lines
// by line value (splitByLine). Cost of goods is the stock sale value of each item (T-27).
// Return costs and ad spend are not in this read yet.

export type SalesByItemRange = { from: string; to: string };

export type SalesByItemFilters = { platform?: string; shop?: string };

export class SalesByItemForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'SalesByItemForbiddenError';
  }
}

export type SalesByItemRow = {
  itemId: string | null;
  itemName: string;
  units: number;
  revenue: number;
  platformFees: number | null;
  costOfGoods: number | null;
  profit: number | null;
  margin: number | null;
};

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const lineValueOf = (unitPrice: number, quantity: number, discount: number) =>
  unitPrice * quantity - discount;

export const loadSalesByItem = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: SalesByItemRange,
  filters: SalesByItemFilters,
): Promise<{ items: SalesByItemRow[] }> => {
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
        outcome: salesOrder.outcome,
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
    if (orders.length === 0) return { items: [] };
    const orderIds = orders.map(order => order.id);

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
      // Line order fixes the remainder of the fee split (splitByLine gives it to the last line).
      .orderBy(orderLine.salesOrderId, orderLine.lineNo);

    const shopIds = [...new Set(orders.map(order => order.shopId))];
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
        platformFee: settlementLine.platformFee,
      })
      .from(settlementLine)
      .where(eq(settlementLine.businessId, businessId));

    const movements = await tx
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
        ),
      );

    // Lines of valid orders only: a cancelled or returned order has no revenue (Q-PRF-5).
    const validOrderIds = new Set(
      orders.filter(order => order.outcome === 'valid').map(order => order.id),
    );

    const listingLinks: ListingLink[] = listingRows.map(row => ({
      platformSku: row.platformSkuId,
      linked: row.status === LISTING_STATUS_LINKED,
      components: components
        .filter(component => component.listingId === row.id)
        .map(component => ({
          itemId: component.skuId,
          itemName: `${component.productName} ${component.code}`,
          quantity: component.quantity,
        })),
    }));

    const validLines = lines.filter(line =>
      validOrderIds.has(line.salesOrderId),
    );

    // Per order: its fee (signed in the settlement, a positive cost here) split over its lines
    // by line value. An order with no settlement line has no fee figure: null.
    const feeByOrder = new Map<string, number>();
    for (const settlement of settlements) {
      const order = orders.find(
        candidate =>
          candidate.shopId === settlement.shopId &&
          candidate.platformOrderId === settlement.platformOrderId,
      );
      if (!order || settlement.platformFee === null) continue;
      feeByOrder.set(
        order.id,
        (feeByOrder.get(order.id) ?? 0) - settlement.platformFee,
      );
    }

    const feeByLine = new Map<string, number | null>();
    for (const orderId of validOrderIds) {
      const orderLines = validLines.filter(
        line => line.salesOrderId === orderId,
      );
      const fee = feeByOrder.get(orderId);
      const shares = splitByLine(
        fee ?? 0,
        orderLines.map(line =>
          lineValueOf(line.unitPrice, line.quantity, line.discount),
        ),
      );
      orderLines.forEach((line, index) =>
        feeByLine.set(line.id, fee === undefined ? null : shares[index]),
      );
    }

    // The item of each line, with its share of the line's revenue and fee by units.
    const rowsByItem = new Map<string | null, SalesByItemRow>();
    for (const line of validLines) {
      const lineRevenue = lineValueOf(
        line.unitPrice,
        line.quantity,
        line.discount,
      );
      const lineFee = feeByLine.get(line.id) ?? null;
      const links = listingLinks.find(
        candidate => candidate.platformSku === line.sku && candidate.linked,
      );
      const targets = links
        ? links.components.map(component => ({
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

      const revenueShares = splitByLine(
        lineRevenue,
        targets.map(target => target.units),
      );
      const feeShares =
        lineFee === null
          ? targets.map(() => null)
          : splitByLine(
              lineFee,
              targets.map(target => target.units),
            );

      targets.forEach((target, index) => {
        const row = rowsByItem.get(target.itemId) ?? {
          itemId: target.itemId,
          itemName: target.itemName,
          units: 0,
          revenue: 0,
          platformFees: 0,
          costOfGoods: null,
          profit: null,
          margin: null,
        };
        row.units += target.units;
        row.revenue += revenueShares[index];
        const fee = feeShares[index];
        row.platformFees =
          fee === null || row.platformFees === null
            ? null
            : row.platformFees + fee;
        rowsByItem.set(target.itemId, row);
      });
    }

    // Cost of goods: the stock sale value of each item's units (T-27). An item with no sale
    // movement has no cost figure, so its profit is not computed.
    const costBySku = new Map<string, number>();
    for (const movement of movements) {
      if (
        movement.orderLineId === null ||
        movement.value === null ||
        !validLines.some(line => line.id === movement.orderLineId)
      ) {
        continue;
      }
      costBySku.set(
        movement.skuId,
        (costBySku.get(movement.skuId) ?? 0) - movement.value,
      );
    }

    const items = [...rowsByItem.values()].map(row => {
      const cost =
        row.itemId === null ? null : (costBySku.get(row.itemId) ?? null);
      const withCost = { ...row, costOfGoods: cost };
      if (withCost.platformFees === null || cost === null) {
        return { ...withCost, profit: null, margin: null };
      }
      const result = itemProfit({
        revenue: row.revenue,
        platformFee: withCost.platformFees,
        transactionFee: 0,
        shipping: 0,
        packaging: 0,
        affiliate: 0,
        costOfGoods: cost,
        returnCost: 0,
      });
      return { ...withCost, profit: result.profit, margin: result.margin };
    });

    return { items };
  });
};
