import 'server-only';

import { and, eq, sql } from 'drizzle-orm';
import { REORDER_WINDOW_DEFAULT } from '@/constants';
import type { BusinessScope, ReorderListPage, ReorderListRow } from '@/types';

// The whole list before it is cut into pages (see reorder-list-api).
type ReorderListAll = Omit<ReorderListPage, 'paging'>;
import {
  compareForReorder,
  computeReorderPoint,
  displayStock,
  itemVariantText,
  reorderListState,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  product,
  purchaseRecord,
  purchaseRecordLine,
  reorderSetting,
  sku,
  skuSupplier,
  supplier,
} from './database/tables';
import { InventoryItemError, ledgerOf } from './inventory-items';
import { canOpenModule } from './module-access';
import { unitsSoldBySku } from './reorder-point';

// The Products-to-reorder list (T-71, spec m3-inventory "Items to reorder", Q-ROP-2,
// Q-STK-7, Q-ROP-4). Each figure is read in batches for the whole Business, then the rule
// in utils decides who is listed. Needs the `inventory` permission; no money is read.

const NO_ACCESS = 'No access to the inventory';

// Quantity on waiting purchase records per item, in stock units (cancelled and received
// records count for nothing; Q-PUR-1).
const onOrderBySku = async (
  context: BusinessContext,
): Promise<Map<string, number>> => {
  const rows = await context.tx
    .select({
      skuId: purchaseRecordLine.skuId,
      quantity: sql<number>`sum(${purchaseRecordLine.stockQuantity})::int`,
    })
    .from(purchaseRecordLine)
    .innerJoin(
      purchaseRecord,
      and(
        eq(purchaseRecord.businessId, purchaseRecordLine.businessId),
        eq(purchaseRecord.id, purchaseRecordLine.recordId),
      ),
    )
    .where(
      and(
        eq(purchaseRecordLine.businessId, context.businessId),
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.status, 'waiting'),
      ),
    )
    .groupBy(purchaseRecordLine.skuId);
  return new Map(rows.map(row => [row.skuId, Number(row.quantity)]));
};

export const listReorderItems = (
  db: TenantDatabase,
  scope: BusinessScope,
  options: { now?: Date } = {},
): Promise<ReorderListAll> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    // Supplier names need the Suppliers permission (spec Q-PERM-2); the Admin has it.
    const canSeeSuppliers = await canOpenModule(context, 'supplier');
    const now = options.now ?? new Date();
    const [setting] = await context.tx
      .select({ windowDays: reorderSetting.windowDays })
      .from(reorderSetting)
      .where(eq(reorderSetting.businessId, context.businessId));
    const windowDays = setting?.windowDays ?? REORDER_WINDOW_DEFAULT;

    const items = await context.tx
      .select({
        skuId: sku.id,
        name: product.name,
        optionValues: sku.optionValues,
        code: sku.code,
        unit: sku.unit,
        manualReorderLevel: sku.manualReorderLevel,
        ownLeadTimeDays: sku.leadTimeDays,
        safetyStock: sku.safetyStock,
        supplierId: supplier.id,
        supplierName: supplier.name,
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
      .where(
        and(eq(sku.businessId, context.businessId), eq(sku.status, 'active')),
      );

    const ledgers = await ledgerOf(
      context,
      items.map(item => item.skuId),
    );
    const unitsSold = await unitsSoldBySku(context, windowDays, now);
    const onOrder = await onOrderBySku(context);

    let uncheckedCount = 0;
    const rows: ReorderListRow[] = [];
    for (const item of items) {
      const ledger = ledgers.get(item.skuId);
      // An item whose opening stock was never entered is left out (Q-STK-7).
      if (!ledger?.counted) continue;

      const stock = displayStock(ledger.total - ledger.expired).shown;
      const leadTimeDays = item.ownLeadTimeDays ?? item.supplierLeadTimeDays;
      const calculatedPoint = computeReorderPoint({
        unitsSold: unitsSold.get(item.skuId) ?? 0,
        days: windowDays,
        leadTimeDays,
        safetyStock: item.safetyStock,
      }).value;
      const state = reorderListState({
        stock,
        manualReorderLevel: item.manualReorderLevel,
        calculatedPoint,
        leadTimeDays,
        onOrder: onOrder.get(item.skuId) ?? 0,
      });

      if (!state.isListed) {
        if (state.reorderPoint === null) uncheckedCount += 1;
        continue;
      }
      rows.push({
        skuId: item.skuId,
        name: item.name,
        variant: itemVariantText(item.optionValues),
        code: item.code,
        unit: item.unit,
        stock,
        reorderPoint: state.reorderPoint,
        onOrder: onOrder.get(item.skuId) ?? 0,
        suggestedQuantity: state.suggestedQuantity,
        leadTimeDays,
        supplierId: canSeeSuppliers ? (item.supplierId ?? null) : null,
        supplierName: canSeeSuppliers ? (item.supplierName ?? null) : null,
        isOutOfStock: state.isOutOfStock,
        reminder: state.reminder,
      });
    }

    rows.sort(compareForReorder);
    return { rows, uncheckedCount, canSeeSuppliers };
  });
