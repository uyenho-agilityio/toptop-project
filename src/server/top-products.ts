import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, LISTING_STATUS_LINKED } from '@/constants';
import type { BusinessScope, TopProductRow, TopProductsPage } from '@/types';
import {
  addDays,
  isEndedOrder,
  rankTopProducts,
  UNLINKED_ITEM_NAME,
} from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  listing,
  listingComponent,
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
} from './database/tables';
import { isBusinessPermitted } from './permissions';

// The top-selling base items (T-51, design-t51.md round 7). A platform SKU is linked to inventory
// items through its listing, as in T-50: a combo line counts its base items (line quantity ×
// component quantity). A combo with more than one base item splits its line value by the units of
// each component. A platform SKU with no linked listing goes to one row, "Chưa liên kết".
// Only valid orders count (Q-ENG-4): cancelled and returned orders are left out.

export type TopProductsRange = { from: string; to: string };

export type TopProductsFilters = { platform?: string; shop?: string };

export class TopProductsForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'TopProductsForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const EMPTY_PAGE: TopProductsPage = { byRevenue: [], byQuantity: [] };
const UNLINKED_KEY = 'unlinked';

type Accumulator = {
  itemId: string | null;
  itemName: string;
  quantity: number;
  revenue: number;
};

const addTo = (
  rows: Map<string, Accumulator>,
  key: string,
  itemId: string | null,
  itemName: string,
  quantity: number,
  revenue: number,
) => {
  const row = rows.get(key) ?? { itemId, itemName, quantity: 0, revenue: 0 };
  row.quantity += quantity;
  row.revenue += revenue;
  rows.set(key, row);
};

/** Top base items by net revenue and by quantity, for a scope. Refuses a scope without the Sales grant. */
export const loadTopProducts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: TopProductsRange,
  filters: TopProductsFilters,
  limit: number,
): Promise<TopProductsPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new TopProductsForbiddenError();

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    const orders = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        status: salesOrder.status,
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
    const validOrders = orders.filter(order => !isEndedOrder(order.status));
    if (validOrders.length === 0) return EMPTY_PAGE;

    const lines = await tx
      .select({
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
          inArray(
            orderLine.salesOrderId,
            validOrders.map(order => order.id),
          ),
        ),
      );

    const shopIds = [...new Set(validOrders.map(order => order.shopId))];
    const listings = await tx
      .select({
        id: listing.id,
        shopId: listing.shopId,
        platformSkuId: listing.platformSkuId,
        status: listing.status,
      })
      .from(listing)
      .where(
        and(
          eq(listing.businessId, businessId),
          inArray(listing.shopId, shopIds),
        ),
      );
    const components = listings.length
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
                listings.map(row => row.id),
              ),
            ),
          )
      : [];

    const orderById = new Map(validOrders.map(order => [order.id, order]));
    const componentsByListing = new Map<string, typeof components>();
    for (const component of components) {
      componentsByListing.set(component.listingId, [
        ...(componentsByListing.get(component.listingId) ?? []),
        component,
      ]);
    }
    const linkByShopSku = new Map<string, string>();
    for (const row of listings) {
      if (row.status === LISTING_STATUS_LINKED) {
        linkByShopSku.set(`${row.shopId}:${row.platformSkuId}`, row.id);
      }
    }

    const rows = new Map<string, Accumulator>();
    for (const line of lines) {
      const order = orderById.get(line.salesOrderId);
      if (!order) continue;
      const value = line.unitPrice * line.quantity - line.discount;
      const listingId = linkByShopSku.get(`${order.shopId}:${line.sku}`);
      const linked = listingId
        ? (componentsByListing.get(listingId) ?? [])
        : [];

      if (linked.length === 0) {
        addTo(
          rows,
          UNLINKED_KEY,
          null,
          UNLINKED_ITEM_NAME,
          line.quantity,
          value,
        );
        continue;
      }

      // Units per component; the line value follows the units, the last component takes the rest.
      const unitsOf = linked.map(
        component => line.quantity * component.quantity,
      );
      const totalUnits = unitsOf.reduce((total, units) => total + units, 0);
      let remaining = value;
      linked.forEach((component, index) => {
        const isLast = index === linked.length - 1;
        const share = isLast
          ? remaining
          : Math.floor((value * unitsOf[index]) / totalUnits);
        remaining -= share;
        addTo(
          rows,
          `item:${component.skuId}`,
          component.skuId,
          `${component.productName} ${component.code}`,
          unitsOf[index],
          share,
        );
      });
    }

    const list: TopProductRow[] = [...rows.entries()].map(([key, row]) => ({
      key,
      itemId: row.itemId,
      itemName: row.itemName,
      quantity: row.quantity,
      revenue: row.revenue,
    }));
    return {
      byRevenue: rankTopProducts(list, 'revenue', limit),
      byQuantity: rankTopProducts(list, 'quantity', limit),
    };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The top base items for the signed-in person's Business. */
export const loadTopProductsForUser = (
  userId: string,
  range: TopProductsRange,
  filters: TopProductsFilters,
  limit: number,
): Promise<TopProductsPage> =>
  withDb(async db =>
    loadTopProducts(
      db,
      await invitationScopeFor(db, userId),
      range,
      filters,
      limit,
    ),
  );
