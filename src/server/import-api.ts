import 'server-only';

import { TIKTOK_INCOME_FORMAT } from '@/constants';
import { importOrdersInputSchema, type ImportOrdersParsed } from '@/schemas';
import { detectDelimiter, detectFileFormat, readCsvRows } from '@/utils';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { importTiktokIncome, previewTiktokIncomeImport } from './import-income';
import {
  ImportError,
  importTiktokOrders,
  previewTiktokOrdersImport,
} from './import-orders';
import { ModuleAccessError } from './module-access';
import { ShopError } from './shops';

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

// A file is an income (settlement) file when its header row has the income format's
// required columns; any other file goes to the orders import.
const isIncomeFile = (text: string): boolean => {
  const headers = readCsvRows(text, detectDelimiter(text))[0] ?? [];
  return (
    detectFileFormat(headers, [TIKTOK_INCOME_FORMAT])?.code ===
    TIKTOK_INCOME_FORMAT.code
  );
};

// Previews one file for a shop (Admin only): the counts and, for an orders file, the
// first rows the import would save. Nothing is written.
export const previewOrdersRoute = (userId: string, request: Request) =>
  answer(async () => {
    const read = await readBody(request);
    if (!read.ok) return read.response;

    const preview = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      return isIncomeFile(read.body.text)
        ? {
            ...(await previewTiktokIncomeImport(db, scope, read.body)),
            rows: [],
          }
        : await previewTiktokOrdersImport(db, scope, read.body);
    });
    return json(preview, 200);
  });

// Imports one file into a shop (Admin only). A body the schema refuses answers 400
// with each path and code; a file with a bad row answers 422 with every problem.
export const importOrdersRoute = (userId: string, request: Request) =>
  answer(async () => {
    const read = await readBody(request);
    if (!read.ok) return read.response;

    const result = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      return isIncomeFile(read.body.text)
        ? importTiktokIncome(db, scope, read.body)
        : importTiktokOrders(db, scope, read.body);
    });
    return json(result, 201);
  });
