import 'server-only';

import { z } from 'zod';
import {
  createSupplierInputSchema,
  updateSupplierInputSchema,
} from '@/schemas';
import type { SupplierListPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  createSupplier,
  listSuppliers,
  SupplierError,
  updateSupplier,
} from './suppliers';

// The supplier API (T-76). Each function runs for an account that has passed its
// route's permission check; it resolves the caller's Business, runs the service and
// turns its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SupplierError || error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The Suppliers tab for the page. The list needs the `supplier` permission (checked in
// the service).
export const loadSupplierPage = (userId: string): Promise<SupplierListPage> =>
  withDb(async db => listSuppliers(db, await invitationScopeFor(db, userId)));

// Adds a supplier (Admin only). The body is validated with the same schema as the form;
// a value the schema refuses answers 400.
export const createSupplierRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = createSupplierInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Check the supplier: a value is not valid' }, 400);

    const supplier = await withDb(async db =>
      createSupplier(db, await invitationScopeFor(db, userId), parsed.data),
    );
    return json(supplier, 201);
  });

// Changes, deactivates or reactivates one supplier (Admin only). An id that is not a
// UUID is not a supplier.
export const updateSupplierRoute = (
  userId: string,
  supplierId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(supplierId).success)
      return json({ error: 'Supplier not found' }, 404);
    const parsed = updateSupplierInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Check the supplier: a value is not valid' }, 400);

    const supplier = await withDb(async db =>
      updateSupplier(
        db,
        await invitationScopeFor(db, userId),
        supplierId,
        parsed.data,
      ),
    );
    return json(supplier);
  });
