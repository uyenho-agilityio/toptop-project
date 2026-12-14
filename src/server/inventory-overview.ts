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

const NO_ACCESS = 'No access to the inventory';
const DAY_MS = 24 * 60 * 60 * 1000;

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

export const listInventoryOverview = (
  db: TenantDatabase,
  scope: BusinessScope,
  options: { windowDays: SlowMovingWindowDays; now?: Date },
): Promise<InventoryOverview> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    const canSeeValue = await canOpenModule(context, 'supplier');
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

    const overviewItems: OverviewItem[] = items.map(item => {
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
    // Active items never counted, for the bulk entry (Q-STK-7), by name.
    const notCountedItems: OpeningStockItem[] = items
      .filter(
        item =>
          item.status === 'active' &&
          !(ledgers.get(item.skuId)?.counted ?? false),
      )
      .map(item => ({
        skuId: item.skuId,
        name: item.name,
        variant: itemVariantText(item.optionValues),
        code: item.code,
        unit: item.unit,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      windowDays,
      summary: summarizeInventory(overviewItems, slowBefore, canSeeValue),
      notCountedItems,
    };
  });
