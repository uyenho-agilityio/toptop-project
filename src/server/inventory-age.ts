import 'server-only';

import { and, eq, inArray } from 'drizzle-orm';
import type { BusinessScope, InventoryStockAge, StockAgeRow } from '@/types';
import {
  ageStock,
  itemVariantText,
  paginate,
  type StockAge,
  type StockEvent,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { product, sku, stockMovement } from './database/tables';
import { InventoryItemError } from './inventory-items';
import { canOpenModule } from './module-access';
import { appToday } from './lot-stock';

// The stock-age report (T-75, spec m3-inventory Q-ANL-2). Reads the stock ledger lines of the
// active items and ages what is left, oldest stock sold first (utils/stock-age).

const NO_ACCESS = 'No access to the inventory';

// Every ledger line of the given items, grouped by item, with its effective day and quantity.
const linesBySku = async (
  context: BusinessContext,
  skuIds: string[],
): Promise<Map<string, StockEvent[]>> => {
  const grouped = new Map<string, StockEvent[]>();
  if (skuIds.length === 0) return grouped;
  const rows = await context.tx
    .select({
      skuId: stockMovement.skuId,
      day: stockMovement.effectiveDate,
      quantity: stockMovement.quantity,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        inArray(stockMovement.skuId, skuIds),
      ),
    );
  rows.forEach(row => {
    const events = grouped.get(row.skuId) ?? [];
    events.push({ day: row.day, quantity: row.quantity });
    grouped.set(row.skuId, events);
  });
  return grouped;
};

const sumAge = (bands: StockAge[]): StockAge =>
  bands.reduce(
    (total, band) => ({
      under30: total.under30 + band.under30,
      from30to90: total.from30to90 + band.from30to90,
      over90: total.over90 + band.over90,
    }),
    { under30: 0, from30to90: 0, over90: 0 },
  );

export const listStockAge = (
  db: TenantDatabase,
  scope: BusinessScope,
  options: { page: number; pageSize: number; now?: Date },
): Promise<InventoryStockAge> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    const today = appToday(options.now);
    const items = await context.tx
      .select({
        skuId: sku.id,
        name: product.name,
        code: sku.code,
        unit: sku.unit,
        optionValues: sku.optionValues,
      })
      .from(sku)
      .innerJoin(
        product,
        and(
          eq(product.businessId, sku.businessId),
          eq(product.id, sku.productId),
        ),
      )
      .where(
        and(eq(sku.businessId, context.businessId), eq(sku.status, 'active')),
      );

    const lines = await linesBySku(
      context,
      items.map(item => item.skuId),
    );

    const rows: StockAgeRow[] = items
      .map(item => ({
        skuId: item.skuId,
        name: item.name,
        variant: itemVariantText(item.optionValues),
        code: item.code,
        unit: item.unit,
        age: ageStock(lines.get(item.skuId) ?? [], today),
      }))
      .filter(row => row.age.under30 + row.age.from30to90 + row.age.over90 > 0)
      .sort((a, b) => a.name.localeCompare(b.name));

    const listed = paginate(rows, options.page, options.pageSize);
    return {
      rows: listed.rows,
      totals: sumAge(rows.map(row => row.age)),
      paging: listed.paging,
    };
  });
