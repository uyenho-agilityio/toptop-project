import 'server-only';

import {
  TIKTOK_AFFILIATE_FORMAT,
  TIKTOK_INCOME_FORMAT,
  TIKTOK_PRODUCTS_FORMAT,
  TIKTOK_UNSETTLED_FORMAT,
} from '@/constants';
import { importOrdersInputSchema, type ImportOrdersParsed } from '@/schemas';
import type { BusinessScope, ImportPreview } from '@/types';
import { detectDelimiter, detectFileFormat, readCsvRows } from '@/utils';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  importTiktokAffiliate,
  previewTiktokAffiliateImport,
} from './import-affiliate';
import { importTiktokIncome, previewTiktokIncomeImport } from './import-income';
import {
  importTiktokProducts,
  previewTiktokProductsImport,
} from './import-products';
import {
  importTiktokUnsettled,
  previewTiktokUnsettledImport,
} from './import-unsettled';
import {
  ImportError,
  importTiktokOrders,
  previewTiktokOrdersImport,
} from './import-orders';
import { ModuleAccessError } from './module-access';
import { ShopError } from './shops';
import { firstImportOfShop } from './import-shop-owner';

// The orders import API (T-37): a preview and the import itself. The routes run for an
// account that has passed `withAccess('admin')`; this resolves the caller's Business,
// runs the service and turns its errors into HTTP responses. A refused file writes
// nothing, and a preview never writes.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ImportError)
      return json(
        { error: error.message, problems: error.problems },
        error.status,
      );
    if (error instanceof ModuleAccessError || error instanceof ShopError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// Reads the body of either route; a body the schema refuses answers 400 with each path
// and code, and the route does not run.
const readBody = async (
  request: Request,
): Promise<
  { ok: true; body: ImportOrdersParsed } | { ok: false; response: Response }
> => {
  const parsed = importOrdersInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (parsed.success) return { ok: true, body: parsed.data };
  return {
    ok: false,
    response: json(
      {
        error: 'Check the file: a value is not valid',
        issues: parsed.error.issues.map(issue => ({
          path: issue.path.map(String).join('.'),
          code: issue.message,
        })),
      },
      400,
    ),
  };
};

// The kind of a file, read from its header: the settlement (income) and affiliate files
// have their header on row 1, the unsettled-orders file on row 5; any other file is an
// orders file.
type FileKind = 'income' | 'unsettled' | 'affiliate' | 'products' | 'orders';

const kindOf = (text: string): FileKind => {
  const rows = readCsvRows(text, detectDelimiter(text));
  if (
    detectFileFormat(rows[0] ?? [], [TIKTOK_INCOME_FORMAT])?.code ===
    TIKTOK_INCOME_FORMAT.code
  )
    return 'income';
  if (
    detectFileFormat(rows[TIKTOK_UNSETTLED_FORMAT.headerRow! - 1] ?? [], [
      TIKTOK_UNSETTLED_FORMAT,
    ])?.code === TIKTOK_UNSETTLED_FORMAT.code
  )
    return 'unsettled';
  if (
    detectFileFormat(rows[0] ?? [], [TIKTOK_AFFILIATE_FORMAT])?.code ===
    TIKTOK_AFFILIATE_FORMAT.code
  )
    return 'affiliate';
  if (
    detectFileFormat(rows[0] ?? [], [TIKTOK_PRODUCTS_FORMAT])?.code ===
    TIKTOK_PRODUCTS_FORMAT.code
  )
    return 'products';
  return 'orders';
};

// Previews one file for a shop (Admin only): the counts and, for an orders file, the
// first rows the import would save. Nothing is written.
export const previewOrdersRoute = (userId: string, request: Request) =>
  answer(async () => {
    const read = await readBody(request);
    if (!read.ok) return read.response;

    const preview = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      const firstImport = await firstImportOfShop(db, scope, read.body.shopId);
      const result = await previewFor(db, scope, read.body);
      return { ...result, firstImport };
    });
    return json(preview, 200);
  });

// The preview of one file, by its kind. Nothing is written.
const previewFor = (
  db: TenantDatabase,
  scope: BusinessScope,
  body: ImportOrdersParsed,
): Promise<ImportPreview> => {
  switch (kindOf(body.text)) {
    case 'income':
      return previewTiktokIncomeImport(db, scope, body).then(result => ({
        ...result,
        rows: [],
      }));
    case 'unsettled':
      return previewTiktokUnsettledImport(db, scope, body).then(result => ({
        ...result,
        rows: [],
      }));
    case 'affiliate':
      return previewTiktokAffiliateImport(db, scope, body).then(result => ({
        ...result,
        rows: [],
      }));
    case 'products':
      return previewTiktokProductsImport(db, scope, body).then(result => ({
        ...result,
        rows: [],
      }));
    case 'orders':
      return previewTiktokOrdersImport(db, scope, body);
  }
};

// Imports one file into a shop (Admin only). A body the schema refuses answers 400
// with each path and code; a file with a bad row answers 422 with every problem.
export const importOrdersRoute = (userId: string, request: Request) =>
  answer(async () => {
    const read = await readBody(request);
    if (!read.ok) return read.response;

    const result = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      switch (kindOf(read.body.text)) {
        case 'income':
          return importTiktokIncome(db, scope, read.body);
        case 'unsettled':
          return importTiktokUnsettled(db, scope, read.body);
        case 'affiliate':
          return importTiktokAffiliate(db, scope, read.body);
        case 'products':
          return importTiktokProducts(db, scope, read.body);
        case 'orders':
          return importTiktokOrders(
            db,
            scope,
            read.body,
            getServerEnv().BUYER_KEY_SECRET,
          );
      }
    });
    return json(result, 201);
  });
