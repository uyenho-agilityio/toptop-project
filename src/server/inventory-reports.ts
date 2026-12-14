import 'server-only';

import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import type { SlowMovingWindowDays, StockMovementType } from '@/constants';
import type {
  BusinessScope,
  MovementFilter,
  MovementPage,
  MovementRow,
  StockListPage,
  StockListSection,
} from '@/types';
import {
  isLowStock,
  isOutOfStock,
  isSlowMoving,
  itemVariantText,
  paginate,
  pagingFor,
} from '@/utils';
import {
  withBusiness,
  type TenantDatabase,
  type BusinessContext,
} from './database';
import { product, sku, stockMovement } from './database/tables';
import { InventoryItemError } from './inventory-items';
import { canOpenModule } from './module-access';
import { overviewRowsIn, type OverviewRow } from './inventory-overview';

// The Reports tab (T-75, spec m3-inventory). The stock lists use the same item rows and rules as
// the Overview (T-74), so a figure and its list always agree. The movement history reads the
// stock ledger of the whole Business. Both need the `inventory` permission.

const NO_ACCESS = 'No access to the inventory';

const LIST_RULES: Record<
  StockListSection,
  (row: OverviewRow, slowBefore: string) => boolean
> = {
  low: row => isLowStock(row),
  out: row => isOutOfStock(row),
  slow: (row, slowBefore) => isSlowMoving(row, slowBefore),
};

export const listStockReport = (
  db: TenantDatabase,
  scope: BusinessScope,
  options: {
    section: StockListSection;
    windowDays: SlowMovingWindowDays;
    page: number;
    pageSize: number;
    now?: Date;
  },
): Promise<StockListPage> =>
  withBusiness(db, scope, async context => {
    const { rows, slowBefore } = await overviewRowsIn(context, options);
    const rule = LIST_RULES[options.section];
    const listed = rows
      .filter(row => row.status === 'active' && rule(row, slowBefore))
      .map(row => ({
        skuId: row.skuId,
        name: row.name,
        variant: row.variant,
        code: row.code,
        unit: row.unit,
        stock: row.stock,
        reorderPoint: row.reorderPoint,
        lastSaleDate: row.lastSaleDate,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return paginate(listed, options.page, options.pageSize);
  });

// Escapes the LIKE wildcards so a typed `%` or `_` is searched as text.
const likeText = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

const movementConditions = (
  context: BusinessContext,
  filter: MovementFilter,
) => {
  const conditions = [eq(stockMovement.businessId, context.businessId)];
  if (filter.type) conditions.push(eq(stockMovement.movementType, filter.type));
  if (filter.from)
    conditions.push(gte(stockMovement.effectiveDate, filter.from));
  if (filter.to) conditions.push(lte(stockMovement.effectiveDate, filter.to));
  if (filter.q) {
    const pattern = likeText(filter.q);
    const byText = or(ilike(product.name, pattern), ilike(sku.code, pattern));
    if (byText) conditions.push(byText);
  }
  return and(...conditions);
};

export const listMovementHistory = (
  db: TenantDatabase,
  scope: BusinessScope,
  filter: MovementFilter,
): Promise<MovementPage> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    const where = movementConditions(context, filter);
    const [{ total }] = await context.tx
      .select({ total: sql<number>`count(*)::int` })
      .from(stockMovement)
      .innerJoin(
        sku,
        and(
          eq(sku.businessId, stockMovement.businessId),
          eq(sku.id, stockMovement.skuId),
        ),
      )
      .innerJoin(
        product,
        and(
          eq(product.businessId, sku.businessId),
          eq(product.id, sku.productId),
        ),
      )
      .where(where);

    const paging = pagingFor(total, filter.page, filter.pageSize);
    const rows = await context.tx
      .select({
        id: stockMovement.id,
        skuId: stockMovement.skuId,
        name: product.name,
        code: sku.code,
        unit: sku.unit,
        optionValues: sku.optionValues,
        movementType: stockMovement.movementType,
        quantity: stockMovement.quantity,
        reasonCode: stockMovement.reasonCode,
        note: stockMovement.note,
        effectiveDate: stockMovement.effectiveDate,
      })
      .from(stockMovement)
      .innerJoin(
        sku,
        and(
          eq(sku.businessId, stockMovement.businessId),
          eq(sku.id, stockMovement.skuId),
        ),
      )
      .innerJoin(
        product,
        and(
          eq(product.businessId, sku.businessId),
          eq(product.id, sku.productId),
        ),
      )
      .where(where)
      .orderBy(
        desc(stockMovement.effectiveDate),
        desc(stockMovement.createdAt),
        asc(stockMovement.id),
      )
      .limit(paging.pageSize)
      .offset((paging.page - 1) * paging.pageSize);

    const mapped: MovementRow[] = rows.map(row => ({
      id: row.id,
      skuId: row.skuId,
      name: row.name,
      variant: itemVariantText(row.optionValues),
      code: row.code,
      unit: row.unit,
      movementType: row.movementType as StockMovementType,
      quantity: row.quantity,
      reasonCode: row.reasonCode,
      note: row.note,
      effectiveDate: row.effectiveDate,
    }));

    return { rows: mapped, paging };
  });
