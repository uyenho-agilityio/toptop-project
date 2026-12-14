import 'server-only';

import type { BusinessScope, BulkOpeningCountResult } from '@/types';
import {
  bulkOpeningCountInputSchema,
  type BulkOpeningCountInput,
} from '@/schemas';
import { withBusiness, type TenantDatabase } from './database';
import { InventoryItemError, ledgerOf } from './inventory-items';
import { isAdmin } from './module-access';
import { dayInZone } from './reorder-point';
import { postManualMovement } from './stock-movements';

// The bulk entry of opening stock (T-74, spec m3-inventory Q-STK-7). Each item never counted
// gets one count line with its figure, through the same count path as a manual count
// (T-72). An item already counted is skipped, so a figure is never entered twice. Admin only.

const NOT_ADMIN = 'Only an Admin can enter stock';

export const postBulkOpeningCount = async (
  db: TenantDatabase,
  scope: BusinessScope,
  input: BulkOpeningCountInput,
  options: { now?: Date } = {},
): Promise<BulkOpeningCountResult> => {
  const { lines } = bulkOpeningCountInputSchema.parse(input);
  // One line per item: the last figure given for an item wins.
  const unique = [...new Map(lines.map(line => [line.skuId, line])).values()];

  const ledgers = await withBusiness(db, scope, async context => {
    if (!(await isAdmin(context))) throw new InventoryItemError(403, NOT_ADMIN);
    return ledgerOf(
      context,
      unique.map(line => line.skuId),
    );
  });

  const effectiveDate = dayInZone(options.now ?? new Date());
  let posted = 0;
  let skipped = 0;
  for (const line of unique) {
    if (ledgers.get(line.skuId)?.counted) {
      skipped += 1;
      continue;
    }
    await postManualMovement(db, scope, {
      skuId: line.skuId,
      movementType: 'count',
      quantity: line.quantity,
      effectiveDate,
    });
    posted += 1;
  }
  return { posted, skipped };
};
