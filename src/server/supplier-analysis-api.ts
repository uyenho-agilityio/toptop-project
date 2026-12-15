import 'server-only';

import { supplierAnalysisQuerySchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import { readSupplierAnalysis } from './supplier-analysis';

// The supplier analysis API (T-81). Runs for an account that has passed the route's permission
// check (the Suppliers module). The filters and paging come from the URL query; a value the
// schema refuses answers 400.

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The analysis for the filters and paging in the URL.
export const supplierAnalysisRoute = async (
  userId: string,
  search: string,
): Promise<Response> => {
  const parsed = supplierAnalysisQuerySchema.safeParse(
    Object.fromEntries(new URLSearchParams(search)),
  );
  if (!parsed.success)
    return Response.json(
      { error: 'Check the filters: a value is not valid' },
      { status: 400 },
    );

  try {
    const analysis = await withDb(async db =>
      readSupplierAnalysis(
        db,
        await invitationScopeFor(db, userId),
        parsed.data,
      ),
    );
    return Response.json(analysis);
  } catch (error) {
    if (error instanceof ModuleAccessError)
      return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
};
