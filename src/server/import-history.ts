import 'server-only';

import { and, desc, eq } from 'drizzle-orm';
import { IMPORT_HISTORY_PAGE_SIZE, type ImportFileKind } from '@/constants';
import type {
  BusinessScope,
  ImportBatchView,
  ImportHistoryPage,
} from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { importBatch, shop, user } from './database/tables';
import { assertAdmin } from './module-access';

// The import history of the caller's Business (T-38, spec m2-import-entry): one row
// per completed import, newest first, 20 per page. Admin only, own Business only.
// Nothing is written here, and an import never deletes a row of this list.

export const listImportHistory = (
  db: TenantDatabase,
  scope: BusinessScope,
  filter: { page?: number } = {},
): Promise<ImportHistoryPage> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const page = Math.max(1, filter.page ?? 1);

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
      .limit(IMPORT_HISTORY_PAGE_SIZE + 1)
      .offset((page - 1) * IMPORT_HISTORY_PAGE_SIZE);

    return {
      batches: rows
        .slice(0, IMPORT_HISTORY_PAGE_SIZE)
        .map((row): ImportBatchView => ({
          ...row,
          fileKind: row.fileKind as ImportFileKind,
          createdAt: row.createdAt.toISOString(),
        })),
      page,
      hasNext: rows.length > IMPORT_HISTORY_PAGE_SIZE,
    };
  });
