import 'server-only';

import type {
  BusinessScope,
  GrowthMatrixPage,
  InventoryPaging,
  PageRequest,
} from '@/types';
import { classifyMatrix } from '@/utils';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted } from './permissions';
import {
  loadSalesByItem,
  type SalesByItemFilters,
  type SalesByItemRange,
} from './sales-by-item';
import { loadMatrixThresholds } from './thresholds';

// The growth and margin matrix (T-142, spec Q-SAL-8). The figures come from the Platforms tab read
// (T-50), so they match the other sales cards. The previous period is passed in: the period filter
// gives it (the whole previous month for Monthly, Q-PER-7), the same as the Sales overview.

export class GrowthMatrixForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'GrowthMatrixForbiddenError';
  }
}

export type GrowthMatrixRanges = {
  current: SalesByItemRange;
  previous: SalesByItemRange;
};

// The page of the list of items not plotted (list-pagination rule), sliced on the server.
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

/** The growth and margin matrix for a scope, over the chosen period and the previous one. */
export const loadGrowthMatrix = async (
  db: TenantDatabase,
  scope: BusinessScope,
  ranges: GrowthMatrixRanges,
  filters: SalesByItemFilters,
  request: PageRequest,
): Promise<GrowthMatrixPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new GrowthMatrixForbiddenError();

  const thresholds = await loadMatrixThresholds(db, scope);
  const current = await loadSalesByItem(db, scope, ranges.current, filters);
  const previous = await loadSalesByItem(db, scope, ranges.previous, filters);

  const { dots, excluded } = classifyMatrix(
    current.items.map(row => ({
      itemId: row.itemId,
      itemName: row.itemName,
      revenue: row.revenue,
      costOfGoods: row.costOfGoods,
      margin: row.margin,
    })),
    previous.items.map(row => ({ itemId: row.itemId, revenue: row.revenue })),
    thresholds,
  );
  const { paging, offset } = pagingOf(excluded.length, request);
  return {
    from: ranges.current.from,
    to: ranges.current.to,
    previousFrom: ranges.previous.from,
    previousTo: ranges.previous.to,
    marginTarget: thresholds.marginTarget,
    dots,
    excluded: excluded.slice(offset, offset + paging.pageSize),
    excludedPaging: paging,
  };
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The growth and margin matrix for the signed-in person's Business. */
export const loadGrowthMatrixForUser = (
  userId: string,
  ranges: GrowthMatrixRanges,
  filters: SalesByItemFilters,
  request: PageRequest,
): Promise<GrowthMatrixPage> =>
  withDb(async db =>
    loadGrowthMatrix(
      db,
      await invitationScopeFor(db, userId),
      ranges,
      filters,
      request,
    ),
  );
