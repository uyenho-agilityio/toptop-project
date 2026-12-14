import 'server-only';

import type { BusinessScope, BulkOpeningCountResult } from '@/types';
import {
  bulkOpeningCountInputSchema,
  type BulkOpeningCountInput,
} from '@/schemas';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { withBusiness, type TenantDatabase } from './database';
import { sku } from './database/tables';
import { InventoryItemError, ledgerOf } from './inventory-items';
import { isAdmin } from './module-access';
import { dayInZone } from './reorder-point';
import { postManualMovementIn } from './stock-movements';

// The bulk entry of opening stock (T-74, spec m3-inventory Q-STK-7). Each item never counted
// gets one count line with its figure, through the same count path as a manual count
// (T-72). An item already counted is skipped, so a figure is never entered twice. Admin only.

const NOT_ADMIN = 'Only an Admin can enter stock';

export const postBulkOpeningCount = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: BulkOpeningCountInput,
  options: { now?: Date } = {},
): Promise<BulkOpeningCountResult> => {
  const { lines } = bulkOpeningCountInputSchema.parse(input);
  // One line per item: the last figure given for an item wins.
  const unique = [...new Map(lines.map(line => [line.skuId, line])).values()];
  const ids = unique.map(line => line.skuId).sort();
  const effectiveDate = dayInZone(options.now ?? new Date());

  // One transaction for the whole entry. The items are locked in id order first, so two
  // entries that overlap wait for each other and the second sees the counts the first posted:
  // an item is never counted twice (T-74, Q-STK-7). A failed check saves no line.
  return withBusiness(db, scope, async context => {
    if (!(await isAdmin(context))) throw new InventoryItemError(403, NOT_ADMIN);
    const found = await context.tx
      .select({ id: sku.id })
      .from(sku)
      .where(and(eq(sku.businessId, context.businessId), inArray(sku.id, ids)))
      .orderBy(asc(sku.id))
      .for('update');
    if (found.length !== ids.length)
      throw new InventoryItemError(404, 'Item not found');

    const ledgers = await ledgerOf(context, ids);
    let posted = 0;
    let skipped = 0;
    for (const line of unique) {
      if (ledgers.get(line.skuId)?.counted) {
        skipped += 1;
        continue;
      }
      await postManualMovementIn(context, {
        skuId: line.skuId,
        movementType: 'count',
        quantity: line.quantity,
        effectiveDate,
      });
      posted += 1;
    }
    return { posted, skipped };
  });
};
