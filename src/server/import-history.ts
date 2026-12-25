import 'server-only';

import { and, count, desc, eq } from 'drizzle-orm';
import { INVENTORY_PAGE_SIZE_DEFAULT, type ImportFileKind } from '@/constants';
import type {
  BusinessScope,
  ImportBatchView,
  ImportHistoryPage,
} from '@/types';
import { pagingFor } from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import { importBatch, shop, user } from './database/tables';
import { assertAdmin } from './module-access';

// The import history of the caller's Business (T-38, spec m2-import-entry): one row
// per completed import, newest first, paged like the other lists (15 per page by default). Admin only, own Business only.
// Nothing is written here, and an import never deletes a row of this list.

export const listImportHistory = (
  db: TenantDatabase,
  scope: BusinessScope,
  filter: { page?: number; pageSize?: number } = {},
): Promise<ImportHistoryPage> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const [{ total }] = await context.tx
      .select({ total: count() })
      .from(importBatch)
      .where(eq(importBatch.businessId, context.businessId));
    const paging = pagingFor(
      total,
      filter.page ?? 1,
      filter.pageSize ?? INVENTORY_PAGE_SIZE_DEFAULT,
    );

    const rows = await context.tx
      .select({
        id: importBatch.id,
        createdAt: importBatch.createdAt,
        fileKind: importBatch.fileKind,
        shopName: shop.name,
        fileName: importBatch.fileName,
        totalRows: importBatch.totalRows,
        newRows: importBatch.newRows,
        updatedRows: importBatch.updatedRows,
        unchangedRows: importBatch.unchangedRows,
        importedByName: user.name,
        importedByEmail: user.email,
        periodStart: importBatch.periodStart,
        periodEnd: importBatch.periodEnd,
      })
      .from(importBatch)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, importBatch.businessId),
          eq(shop.id, importBatch.shopId),
        ),
      )
      .innerJoin(user, eq(importBatch.importedBy, user.id))
      .where(eq(importBatch.businessId, context.businessId))
      .orderBy(desc(importBatch.createdAt), desc(importBatch.id))
      .limit(paging.pageSize)
      .offset((paging.page - 1) * paging.pageSize);

    return {
      batches: rows.map(
        ({ periodStart, periodEnd, ...row }): ImportBatchView => ({
          ...row,
          fileKind: row.fileKind as ImportFileKind,
          createdAt: row.createdAt.toISOString(),
          period:
            periodStart && periodEnd
              ? { start: periodStart, end: periodEnd }
              : null,
        }),
      ),
      paging,
    };
  });
