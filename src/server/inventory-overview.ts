import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import { REORDER_WINDOW_DEFAULT, type SlowMovingWindowDays } from '@/constants';
import type {
  BusinessScope,
  InventoryOverview,
  OpeningStockItem,
} from '@/types';
import {
  computeReorderPoint,
  displayStock,
  itemVariantText,
  summarizeInventory,
  type OverviewItem,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  product,
  reorderSetting,
  skuSupplier,
  stockMovement,
  sku,
  supplier,
} from './database/tables';
import { InventoryItemError, ledgerOf } from './inventory-items';
import { canOpenModule } from './module-access';
import { dayInZone, unitsSoldBySku } from './reorder-point';

// The Inventory overview (T-74, spec m3-inventory "Overview and analysis", Q-ANL-2,
// Q-PERM-1). Each figure is read in batches for the whole Business, then the rules in utils
// count them. Needs the `inventory` permission; the stock value only with `supplier`.
// The item rows are shared with the Reports tab (T-75), so both use the same figures.

const NO_ACCESS = 'No access to the inventory';
const DAY_MS = 24 * 60 * 60 * 1000;

// An item row of the overview with its name and unit, for the lists and the bulk entry.
export type OverviewRow = OverviewItem & {
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
};

// Each item's last sale day (Vietnam time), from its sale movements. Null when never sold.
const lastSaleBySku = async (
  context: BusinessContext,
  skuIds: string[],
): Promise<Map<string, string>> => {
  if (skuIds.length === 0) return new Map();
  const rows = await context.tx
    .select({
      skuId: stockMovement.skuId,
      lastSale: sql<string>`max(${stockMovement.effectiveDate})`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.movementType, 'sale'),
        inArray(stockMovement.skuId, skuIds),
      ),
    )
    .groupBy(stockMovement.skuId);
  return new Map(rows.map(row => [row.skuId, row.lastSale]));
};

// The item rows of the Business with their figures, and the first day that is not slow.
// Needs the `inventory` permission.
export const overviewRowsIn = async (
  context: BusinessContext,
  options: { windowDays: SlowMovingWindowDays; now?: Date },
): Promise<{ rows: OverviewRow[]; slowBefore: string }> => {
  if (!(await canOpenModule(context, 'inventory')))
    throw new InventoryItemError(403, NO_ACCESS);

  const now = options.now ?? new Date();
  const { windowDays } = options;
  // The reorder point uses the Business's reorder window (Q-ROP-1), not the slow-moving one.
  const [setting] = await context.tx
    .select({ windowDays: reorderSetting.windowDays })
    .from(reorderSetting)
    .where(eq(reorderSetting.businessId, context.businessId));
  const reorderWindow = setting?.windowDays ?? REORDER_WINDOW_DEFAULT;

  const items = await context.tx
    .select({
      skuId: sku.id,
      productId: sku.productId,
      name: product.name,
      code: sku.code,
      unit: sku.unit,
      optionValues: sku.optionValues,
      status: sku.status,
      stockValue: sku.stockValue,
      manualReorderLevel: sku.manualReorderLevel,
      ownLeadTimeDays: sku.leadTimeDays,
      safetyStock: sku.safetyStock,
      supplierLeadTimeDays: supplier.leadTimeDays,
    })
    .from(sku)
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .leftJoin(
      skuSupplier,
      and(
        eq(skuSupplier.businessId, sku.businessId),
        eq(skuSupplier.skuId, sku.id),
        eq(skuSupplier.isMain, true),
      ),
    )
    .leftJoin(
      supplier,
      and(
        eq(supplier.businessId, skuSupplier.businessId),
        eq(supplier.id, skuSupplier.supplierId),
      ),
    )
    .where(eq(sku.businessId, context.businessId));

  const skuIds = items.map(item => item.skuId);
  const ledgers = await ledgerOf(context, skuIds);
  const unitsSold = await unitsSoldBySku(context, reorderWindow, now);
  const lastSales = await lastSaleBySku(context, skuIds);

  const rows: OverviewRow[] = items.map(item => {
    const ledger = ledgers.get(item.skuId);
    const displayed = displayStock(
      (ledger?.total ?? 0) - (ledger?.expired ?? 0),
    );
    const leadTimeDays = item.ownLeadTimeDays ?? item.supplierLeadTimeDays;
    const calculatedPoint = computeReorderPoint({
      unitsSold: unitsSold.get(item.skuId) ?? 0,
      days: reorderWindow,
      leadTimeDays,
      safetyStock: item.safetyStock,
    }).value;
    return {
      skuId: item.skuId,
      name: item.name,
      variant: itemVariantText(item.optionValues),
      code: item.code,
      unit: item.unit,
      productId: item.productId,
      status: item.status as OverviewItem['status'],
      counted: ledger?.counted ?? false,
      stock: displayed.shown,
      // An item never counted shows no warning (Q-STK-7), so it is not counted as beyond stock.
      beyondStock: ledger?.counted ? displayed.beyondStock : 0,
      reorderPoint: item.manualReorderLevel ?? calculatedPoint,
      lastSaleDate: lastSales.get(item.skuId) ?? null,
      stockValue: item.stockValue,
    };
  });

  // The window is the calendar days ending today; an item last sold before its first day is slow.
  const slowBefore = dayInZone(
    new Date(now.getTime() - (windowDays - 1) * DAY_MS),
  );
  return { rows, slowBefore };
};

export const listInventoryOverview = (
  db: TenantDatabase,
  scope: BusinessScope,
  options: { windowDays: SlowMovingWindowDays; now?: Date },
): Promise<InventoryOverview> =>
  withBusiness(db, scope, async context => {
    const { rows, slowBefore } = await overviewRowsIn(context, options);
    const canSeeValue = await canOpenModule(context, 'supplier');

    // Active items never counted, for the bulk entry (Q-STK-7), by name.
    const notCountedItems: OpeningStockItem[] = rows
      .filter(row => row.status === 'active' && !row.counted)
      .map(row => ({
        skuId: row.skuId,
        name: row.name,
        variant: row.variant,
        code: row.code,
        unit: row.unit,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      windowDays: options.windowDays,
      summary: summarizeInventory(rows, slowBefore, canSeeValue),
      notCountedItems,
    };
  });
