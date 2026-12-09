import 'server-only';

import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { SUPPLIER_RECORD_TYPE, type SupplierStatus } from '@/constants';
import type { CreateSupplierInput, UpdateSupplierInput } from '@/schemas';
import type { BusinessScope, SupplierListPage, SupplierView } from '@/types';
import { recordChange } from './change-log';
import {
  isUniqueViolation,
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { supplier } from './database/tables';
import { assertAdmin, canOpenModule, ModuleAccessError } from './module-access';

// Suppliers (T-76, spec m3-suppliers, Q-SUP-1, Q-PERM-2). Every function runs inside
// `withBusiness`, so it only sees the caller's Business. The list needs the `supplier`
// module (Suppliers permission); writes need the Admin role, checked here and not only
// in the route. Suppliers are deactivated, never deleted.

export class SupplierError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const NOT_FOUND = 'Supplier not found';
const NAME_TAKEN = 'A supplier with this name already exists in this Business';
const NO_ACCESS = 'No access to the suppliers';

type Context = BusinessContext;
type SupplierRow = typeof supplier.$inferSelect;

// The fields the change log records for a supplier, in the order the form shows them.
const FIELDS = [
  'name',
  'contactPerson',
  'phone',
  'email',
  'address',
  'notes',
  'leadTimeDays',
  'creditDays',
] as const;

const toView = (row: SupplierRow): SupplierView => ({
  id: row.id,
  name: row.name,
  contactPerson: row.contactPerson,
  phone: row.phone,
  email: row.email,
  address: row.address,
  notes: row.notes,
  leadTimeDays: row.leadTimeDays,
  creditDays: row.creditDays,
  status: row.status as SupplierStatus,
});

// An empty text field is stored as no value.
const textOf = (value: string) => (value === '' ? null : value);

// One supplier of the caller's Business by id. Another Business's supplier is not found.
const findSupplier = async (context: Context, supplierId: string) => {
  const [row] = await context.tx
    .select()
    .from(supplier)
    .where(
      and(
        eq(supplier.businessId, context.businessId),
        eq(supplier.id, supplierId),
      ),
    )
    .limit(1);
  if (!row) throw new SupplierError(404, NOT_FOUND);
  return toView(row);
};

// Whether another supplier of the Business already has this name, ignoring case and
// surrounding spaces. The unique index is the last guard.
const isNameTaken = async (
  { tx, businessId }: Context,
  name: string,
  exceptSupplierId?: string,
) => {
  const [row] = await tx
    .select({ id: supplier.id })
    .from(supplier)
    .where(
      and(
        eq(supplier.businessId, businessId),
        sql`lower(btrim(${supplier.name})) = ${name.trim().toLowerCase()}`,
        exceptSupplierId ? ne(supplier.id, exceptSupplierId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
};

const createSupplierIn = async (
  context: Context,
  input: CreateSupplierInput,
): Promise<SupplierView> => {
  await assertAdmin(context);
  if (await isNameTaken(context, input.name))
    throw new SupplierError(409, NAME_TAKEN);

  const [row] = await context.tx
    .insert(supplier)
    .values({
      businessId: context.businessId,
      name: input.name,
      contactPerson: textOf(input.contactPerson),
      phone: textOf(input.phone),
      email: textOf(input.email),
      address: textOf(input.address),
      notes: textOf(input.notes),
      leadTimeDays: input.leadTimeDays,
      creditDays: input.creditDays,
    })
    .returning();
  const view = toView(row);

  await recordChange(context, {
    action: 'supplier.created',
    recordType: SUPPLIER_RECORD_TYPE,
    recordId: view.id,
    after: pickFields(view),
  });
  return view;
};

// The logged values of the fields that changed, before and after (Q-LOG-1).
const pickFields = (view: SupplierView) =>
  Object.fromEntries(FIELDS.map(field => [field, view[field]]));

const changedFields = (before: SupplierView, after: SupplierView) => {
  const changed = FIELDS.filter(field => before[field] !== after[field]);
  const pick = (source: SupplierView) =>
    Object.fromEntries(changed.map(field => [field, source[field]]));
  return { changed, before: pick(before), after: pick(after) };
};

const updateSupplierIn = async (
  context: Context,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierView> => {
  await assertAdmin(context);
  const before = await findSupplier(context, supplierId);
  if (
    input.name !== undefined &&
    (await isNameTaken(context, input.name, supplierId))
  )
    throw new SupplierError(409, NAME_TAKEN);

  const changes: Partial<typeof supplier.$inferInsert> = {};
  if (input.name !== undefined) changes.name = input.name;
  if (input.contactPerson !== undefined)
    changes.contactPerson = textOf(input.contactPerson);
  if (input.phone !== undefined) changes.phone = textOf(input.phone);
  if (input.email !== undefined) changes.email = textOf(input.email);
  if (input.address !== undefined) changes.address = textOf(input.address);
  if (input.notes !== undefined) changes.notes = textOf(input.notes);
  if (input.leadTimeDays !== undefined)
    changes.leadTimeDays = input.leadTimeDays;
  if (input.creditDays !== undefined) changes.creditDays = input.creditDays;
  if (input.status !== undefined) changes.status = input.status;
  if (Object.keys(changes).length > 0)
    await context.tx
      .update(supplier)
      .set(changes)
      .where(
        and(
          eq(supplier.businessId, context.businessId),
          eq(supplier.id, supplierId),
        ),
      );

  const after = await findSupplier(context, supplierId);
  if (before.status !== after.status)
    await recordChange(context, {
      action:
        after.status === 'inactive'
          ? 'supplier.deactivated'
          : 'supplier.reactivated',
      recordType: SUPPLIER_RECORD_TYPE,
      recordId: supplierId,
      before: { status: before.status },
      after: { status: after.status },
    });

  const edit = changedFields(before, after);
  if (edit.changed.length > 0)
    await recordChange(context, {
      action: 'supplier.updated',
      recordType: SUPPLIER_RECORD_TYPE,
      recordId: supplierId,
      before: edit.before,
      after: edit.after,
    });

  return after;
};

// A unique violation from a race between two saves becomes the same refusal as the
// check above (the transaction has already rolled back).
const refuseTakenName = (error: unknown): never => {
  if (isUniqueViolation(error)) throw new SupplierError(409, NAME_TAKEN);
  throw error;
};

// Adds a supplier (Admin only).
export const createSupplier = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: CreateSupplierInput,
): Promise<SupplierView> =>
  withBusiness(db, scope, context => createSupplierIn(context, input)).catch(
    refuseTakenName,
  );

// Changes a supplier's fields, or deactivates or reactivates it (Admin only).
export const updateSupplier = (
  db: TenantDatabase,
  scope: BusinessScope,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierView> =>
  withBusiness(db, scope, context =>
    updateSupplierIn(context, supplierId, input),
  ).catch(refuseTakenName);

// The Suppliers tab: every supplier of the caller's Business, active and inactive, by
// name. Needs the `supplier` permission; a User without it is refused.
export const listSuppliers = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<SupplierListPage> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'supplier')))
      throw new ModuleAccessError(403, NO_ACCESS);

    const rows = await context.tx
      .select()
      .from(supplier)
      .where(eq(supplier.businessId, context.businessId))
      .orderBy(asc(supplier.name), asc(supplier.id));
    return { suppliers: rows.map(toView) };
  });
