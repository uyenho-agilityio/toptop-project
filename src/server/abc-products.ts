import 'server-only';

import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { ABC_MIN_DAYS } from '@/constants';
import type {
  AbcItemInput,
  AbcProductsPage,
  BusinessScope,
  InventoryPaging,
  PageRequest,
} from '@/types';
import { addDays, classifyAbc } from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { product, sku, stockMovement } from './database/tables';
import { isBusinessPermitted } from './permissions';
import {
  loadSalesByItem,
  type SalesByItemFilters,
  type SalesByItemRange,
} from './sales-by-item';
import { loadAbcThresholds } from './thresholds';

// ABC product classification (T-141, spec Q-SAL-7). The items are the stock items of the period:
// net revenue from the same read as the Platforms tab (T-50), so the figures match the other sales
// cards, with the same shop and platform filters. Stock on hand is counted up to the last day of
// the period. A period shorter than 30 days uses the last 30 days ending on its last day.

export class AbcProductsForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'AbcProductsForbiddenError';
  }
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  ) + 1;

// The period the figures cover: the chosen one, or the last 30 days when it is shorter.
const periodOf = (range: SalesByItemRange) => {
  const isExtended = daysBetween(range.from, range.to) < ABC_MIN_DAYS;
  return {
    from: isExtended ? addDays(range.to, -(ABC_MIN_DAYS - 1)) : range.from,
    to: range.to,
    isExtended,
  };
};

// The page of the separate list, the same numbers the shared footer shows (list-pagination rule).
const pagingOf = (
  total: number,
  request: PageRequest,
): { paging: InventoryPaging; offset: number } => {
  const pageSize = request.pageSize;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, request.page), pageCount);
  const offset = (page - 1) * pageSize;
  const shown = Math.max(0, Math.min(pageSize, total - offset));
  return {
    offset,
    paging: {
      page,
      pageSize,
      pageCount,
      total,
      from: total === 0 ? 0 : offset + 1,
      to: total === 0 ? 0 : offset + shown,
    },
  };
};

/** The ABC classification of the stock items for a scope, over the chosen period. */
export const loadAbcProducts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: SalesByItemRange,
  filters: SalesByItemFilters,
  request: PageRequest,
): Promise<AbcProductsPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new AbcProductsForbiddenError();

  const period = periodOf(range);
  const thresholds = await loadAbcThresholds(db, scope);
  const sales = await loadSalesByItem(db, scope, period, filters);
  const salesRows = sales.items.filter(row => row.itemId !== null);

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    const stockRows = await tx
      .select({
        skuId: stockMovement.skuId,
        stock: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
      })
      .from(stockMovement)
      .where(
        and(
          eq(stockMovement.businessId, businessId),
          lte(stockMovement.effectiveDate, period.to),
        ),
      )
      .groupBy(stockMovement.skuId);
    const stockBySku = new Map(stockRows.map(row => [row.skuId, row.stock]));

    // Stock items with no sales in the period have zero revenue: they are listed apart.
    const soldIds = new Set(salesRows.map(row => row.itemId as string));
    const unsoldIds = [...stockBySku.entries()]
      .filter(([skuId, stock]) => stock > 0 && !soldIds.has(skuId))
      .map(([skuId]) => skuId);
    const unsoldNames = unsoldIds.length
      ? await tx
          .select({ id: sku.id, code: sku.code, productName: product.name })
          .from(sku)
          .innerJoin(
            product,
            and(
              eq(product.businessId, sku.businessId),
              eq(product.id, sku.productId),
            ),
          )
          .where(
            and(eq(sku.businessId, businessId), inArray(sku.id, unsoldIds)),
          )
      : [];

    const items: AbcItemInput[] = [
      ...salesRows.map(row => ({
        itemId: row.itemId as string,
        itemName: row.itemName,
        revenue: row.revenue,
        stock: stockBySku.get(row.itemId as string) ?? 0,
      })),
      ...unsoldNames.map(row => ({
        itemId: row.id,
        itemName: `${row.productName} ${row.code}`,
        revenue: 0,
        stock: stockBySku.get(row.id) ?? 0,
      })),
    ];

    const { rows, excluded } = classifyAbc(items, thresholds);
    const { paging, offset } = pagingOf(excluded.length, request);
    return {
      from: period.from,
      to: period.to,
      isExtended: period.isExtended,
      rows,
      excluded: excluded.slice(offset, offset + paging.pageSize),
      excludedPaging: paging,
    };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The ABC classification for the signed-in person's Business. */
export const loadAbcProductsForUser = (
  userId: string,
  range: SalesByItemRange,
  filters: SalesByItemFilters,
  request: PageRequest,
): Promise<AbcProductsPage> =>
  withDb(async db =>
    loadAbcProducts(
      db,
      await invitationScopeFor(db, userId),
      range,
      filters,
      request,
    ),
  );
