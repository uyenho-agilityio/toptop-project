import 'server-only';

import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  type PaymentSource,
  PURCHASE_RECORD_NUMBER_DIGITS,
  PURCHASE_RECORD_NUMBER_PREFIX,
  PURCHASE_RECORD_RECORD_TYPE,
  type PurchaseRecordStatus,
  type PurchaseUnitKind,
  type TrackingMode,
} from '@/constants';
import type { CreatePurchaseRecordInput } from '@/schemas';
import { amountOwed, paymentStatus } from '@/utils';
import type {
  BusinessScope,
  PurchaseRecordListPage,
  PurchaseRecordView,
} from '@/types';
import { recordChange } from './change-log';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  product,
  purchasePayment,
  purchaseRecord,
  purchaseRecordCounter,
  purchaseRecordLine,
  sku,
  skuPurchaseUnit,
  skuSupplier,
  supplier,
} from './database/tables';
import { assertAdmin, canOpenModule, ModuleAccessError } from './module-access';

// Purchase records (T-77, spec m3-suppliers, Q-PUR-1, Q-PUR-3, Q-PAY-4, P-PUR-1, Q-SUP-1).
// Every function runs inside `withBusiness`. Writes need the Admin role; reading the
// list needs the `supplier` permission. A waiting record adds no stock and no payable.

export class PurchaseRecordError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const NOT_FOUND = 'Purchase record not found';
const SUPPLIER_NOT_FOUND = 'Supplier not found';
const SUPPLIER_NOT_ACTIVE = 'The supplier is not active';
const ITEM_NOT_ACTIVE = 'An item is not active';
const NO_PURCHASE_UNIT = 'The item has no purchase unit';
const NOT_WAITING = 'Only a waiting record can be changed';
const NO_ACCESS = 'No access to the suppliers';

type Context = BusinessContext;
type ResolvedLine = CreatePurchaseRecordInput['lines'][number] & {
  purchaseUnitName: string | null;
  conversionFactor: number;
};

// The number of a record: PO-0001, PO-0002 and so on.
const numberOf = (value: number) =>
  `${PURCHASE_RECORD_NUMBER_PREFIX}-${String(value).padStart(PURCHASE_RECORD_NUMBER_DIGITS, '0')}`;

// The payment fields of a record (T-78): the status and the amount still owed, calculated
// from the deposit and the payments not cancelled, and every payment with its cancellation.
// What the record bills: the ordered total while waiting; once received, the lines' received
// quantities at their prices (T-79, Q-PUR-1), so a short delivery owes less.
const billedTotalOf = (
  record: typeof purchaseRecord.$inferSelect,
  lines: (typeof purchaseRecordLine.$inferSelect)[],
) => {
  if (record.status !== 'received') return record.total;
  return lines
    .filter(line => line.recordId === record.id)
    .reduce(
      (sum, line) => sum + (line.receivedQuantity ?? 0) * line.unitPrice,
      0,
    );
};

const paymentFieldsOf = (
  record: typeof purchaseRecord.$inferSelect,
  payments: (typeof purchasePayment.$inferSelect)[],
  lines: (typeof purchaseRecordLine.$inferSelect)[],
) => {
  const own = payments.filter(payment => payment.recordId === record.id);
  const calculation = {
    total: billedTotalOf(record, lines),
    depositAmount: record.depositAmount,
    payments: own.map(payment => ({
      amount: payment.amount,
      cancelledAt: payment.cancelledAt?.toISOString() ?? null,
    })),
  };
  return {
    paymentStatus: paymentStatus(calculation),
    amountOwed: amountOwed(calculation),
    payments: own.map(payment => ({
      id: payment.id,
      amount: payment.amount,
      paidOn: payment.paidOn,
      source: payment.source as PaymentSource,
      note: payment.note,
      cancelledAt: payment.cancelledAt?.toISOString() ?? null,
      cancelReason: payment.cancelReason,
    })),
  };
};

// The records of the Business (or the given ones) with their supplier name and lines in
// line order, ordered by number.
const readRecords = async (
  context: Context,
  recordIds?: string[],
): Promise<PurchaseRecordView[]> => {
  const records = await context.tx
    .select({ record: purchaseRecord, supplierName: supplier.name })
    .from(purchaseRecord)
    .innerJoin(
      supplier,
      and(
        eq(supplier.businessId, purchaseRecord.businessId),
        eq(supplier.id, purchaseRecord.supplierId),
      ),
    )
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        recordIds ? inArray(purchaseRecord.id, recordIds) : undefined,
      ),
    )
    .orderBy(asc(purchaseRecord.number));

  const lines = await context.tx
    .select({
      line: purchaseRecordLine,
      itemCode: sku.code,
      trackingMode: product.trackingMode,
    })
    .from(purchaseRecordLine)
    .innerJoin(
      sku,
      and(
        eq(sku.businessId, purchaseRecordLine.businessId),
        eq(sku.id, purchaseRecordLine.skuId),
      ),
    )
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(eq(purchaseRecordLine.businessId, context.businessId))
    .orderBy(asc(purchaseRecordLine.lineNo));

  const payments = await context.tx
    .select()
    .from(purchasePayment)
    .where(
      and(
        eq(purchasePayment.businessId, context.businessId),
        recordIds ? inArray(purchasePayment.recordId, recordIds) : undefined,
      ),
    )
    .orderBy(asc(purchasePayment.createdAt));

  return records.map(({ record, supplierName }): PurchaseRecordView => ({
    id: record.id,
    number: record.number,
    status: record.status as PurchaseRecordStatus,
    supplierId: record.supplierId,
    supplierName,
    orderDate: record.orderDate,
    dueDate: record.dueDate,
    depositAmount: record.depositAmount,
    total: record.total,
    lines: lines
      .filter(row => row.line.recordId === record.id)
      .map(({ line, itemCode, trackingMode }) => ({
        lineId: line.id,
        skuId: line.skuId,
        itemCode,
        quantity: line.quantity,
        unitKind: line.unitKind as PurchaseUnitKind,
        purchaseUnitName: line.purchaseUnitName,
        conversionFactor: line.conversionFactor,
        stockQuantity: line.stockQuantity,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        trackingMode: trackingMode as TrackingMode,
      })),
    ...paymentFieldsOf(
      record,
      payments,
      lines.map(row => row.line),
    ),
  }));
};

// One record of the Business, with its payments (T-78). Not found when it is not the
// Business's own.
export const readRecord = async (context: Context, recordId: string) => {
  const [view] = await readRecords(context, [recordId]);
  if (!view) throw new PurchaseRecordError(404, NOT_FOUND);
  return view;
};

// The supplier must be the Business's own and active.
const checkSupplier = async (context: Context, supplierId: string) => {
  const [row] = await context.tx
    .select({ status: supplier.status })
    .from(supplier)
    .where(
      and(
        eq(supplier.businessId, context.businessId),
        eq(supplier.id, supplierId),
      ),
    )
    .limit(1);
  if (!row) throw new PurchaseRecordError(404, SUPPLIER_NOT_FOUND);
  if (row.status !== 'active')
    throw new PurchaseRecordError(400, SUPPLIER_NOT_ACTIVE);
};

// Every item of the record must be active. A purchase-unit line takes the item's purchase
// unit name and factor as they are now; a stock-unit line has factor 1.
const resolveLines = async (
  context: Context,
  lines: CreatePurchaseRecordInput['lines'],
): Promise<ResolvedLine[]> => {
  const skuIds = [...new Set(lines.map(line => line.skuId))];
  const items = await context.tx
    .select({ id: sku.id, status: sku.status })
    .from(sku)
    .where(
      and(eq(sku.businessId, context.businessId), inArray(sku.id, skuIds)),
    );
  const activeIds = new Set(
    items.filter(item => item.status === 'active').map(item => item.id),
  );
  if (skuIds.some(id => !activeIds.has(id)))
    throw new PurchaseRecordError(400, ITEM_NOT_ACTIVE);

  const units = await context.tx
    .select()
    .from(skuPurchaseUnit)
    .where(
      and(
        eq(skuPurchaseUnit.businessId, context.businessId),
        inArray(skuPurchaseUnit.skuId, skuIds),
      ),
    );

  return lines.map(line => {
    if (line.unitKind === 'stock')
      return { ...line, purchaseUnitName: null, conversionFactor: 1 };
    const unit = units.find(row => row.skuId === line.skuId);
    if (!unit) throw new PurchaseRecordError(400, NO_PURCHASE_UNIT);
    return {
      ...line,
      purchaseUnitName: unit.name,
      conversionFactor: unit.factor,
    };
  });
};

// Writes the lines of a record with their stock quantity and line total.
const insertLines = async (
  context: Context,
  recordId: string,
  lines: ResolvedLine[],
) => {
  await context.tx.insert(purchaseRecordLine).values(
    lines.map((line, index) => ({
      businessId: context.businessId,
      recordId,
      lineNo: index + 1,
      skuId: line.skuId,
      unitKind: line.unitKind,
      purchaseUnitName: line.purchaseUnitName,
      conversionFactor: line.conversionFactor,
      quantity: line.quantity,
      stockQuantity: line.quantity * line.conversionFactor,
      unitPrice: line.unitPrice,
      lineTotal: line.quantity * line.unitPrice,
    })),
  );
};

// An item with no main supplier takes this supplier as its main one (Q-SUP-1).
// An item that already has one keeps it.
const ensureMainSuppliers = async (
  context: Context,
  supplierId: string,
  skuIds: string[],
) => {
  for (const skuId of [...new Set(skuIds)]) {
    const [main] = await context.tx
      .select({ id: skuSupplier.id })
      .from(skuSupplier)
      .where(
        and(
          eq(skuSupplier.businessId, context.businessId),
          eq(skuSupplier.skuId, skuId),
          eq(skuSupplier.isMain, true),
        ),
      )
      .limit(1);
    if (main) continue;
    await context.tx
      .insert(skuSupplier)
      .values({
        businessId: context.businessId,
        skuId,
        supplierId,
        isMain: true,
      })
      .onConflictDoUpdate({
        target: [
          skuSupplier.businessId,
          skuSupplier.skuId,
          skuSupplier.supplierId,
        ],
        set: { isMain: true },
      });
  }
};

// The next record number of the Business, bumped in the same transaction as the record.
const nextNumber = async (context: Context) => {
  const [counter] = await context.tx
    .insert(purchaseRecordCounter)
    .values({ businessId: context.businessId, lastNumber: 1 })
    .onConflictDoUpdate({
      target: purchaseRecordCounter.businessId,
      set: { lastNumber: sql`${purchaseRecordCounter.lastNumber} + 1` },
    })
    .returning({ lastNumber: purchaseRecordCounter.lastNumber });
  return numberOf(counter.lastNumber);
};

const totalOf = (lines: ResolvedLine[]) =>
  lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

// The logged values of a record (Q-LOG-1). No secret is logged.
const loggedOf = (view: PurchaseRecordView) => ({
  number: view.number,
  status: view.status,
  supplierId: view.supplierId,
  orderDate: view.orderDate,
  dueDate: view.dueDate,
  depositAmount: view.depositAmount,
  total: view.total,
});

const createPurchaseRecordIn = async (
  context: Context,
  input: CreatePurchaseRecordInput,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  await checkSupplier(context, input.supplierId);
  const lines = await resolveLines(context, input.lines);

  const [row] = await context.tx
    .insert(purchaseRecord)
    .values({
      businessId: context.businessId,
      number: await nextNumber(context),
      supplierId: input.supplierId,
      status: 'waiting',
      orderDate: input.orderDate,
      dueDate: input.dueDate,
      depositAmount: input.depositAmount,
      total: totalOf(lines),
    })
    .returning();
  await insertLines(context, row.id, lines);
  await ensureMainSuppliers(
    context,
    input.supplierId,
    lines.map(line => line.skuId),
  );

  const view = await readRecord(context, row.id);
  await recordChange(context, {
    action: 'purchase_record.created',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId: row.id,
    after: loggedOf(view),
  });
  return view;
};

// A waiting record is changed as a whole: its fields and lines are replaced and its totals
// recalculated. Its main supplier does not move when the supplier changes.
const updatePurchaseRecordIn = async (
  context: Context,
  recordId: string,
  input: CreatePurchaseRecordInput,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  const before = await readRecord(context, recordId);
  if (before.status !== 'waiting')
    throw new PurchaseRecordError(409, NOT_WAITING);
  await checkSupplier(context, input.supplierId);
  const lines = await resolveLines(context, input.lines);

  await context.tx
    .update(purchaseRecord)
    .set({
      supplierId: input.supplierId,
      orderDate: input.orderDate,
      dueDate: input.dueDate,
      depositAmount: input.depositAmount,
      total: totalOf(lines),
    })
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.id, recordId),
      ),
    );
  await context.tx
    .delete(purchaseRecordLine)
    .where(
      and(
        eq(purchaseRecordLine.businessId, context.businessId),
        eq(purchaseRecordLine.recordId, recordId),
      ),
    );
  await insertLines(context, recordId, lines);
  await ensureMainSuppliers(
    context,
    input.supplierId,
    lines.map(line => line.skuId),
  );

  const view = await readRecord(context, recordId);
  await recordChange(context, {
    action: 'purchase_record.updated',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId,
    before: loggedOf(before),
    after: loggedOf(view),
  });
  return view;
};

// Cancelling keeps the record and its lines; nothing is deleted.
const cancelPurchaseRecordIn = async (
  context: Context,
  recordId: string,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  const before = await readRecord(context, recordId);
  if (before.status !== 'waiting')
    throw new PurchaseRecordError(409, NOT_WAITING);

  await context.tx
    .update(purchaseRecord)
    .set({ status: 'cancelled' })
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.id, recordId),
      ),
    );
  const view = await readRecord(context, recordId);
  await recordChange(context, {
    action: 'purchase_record.cancelled',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId,
    before: { status: before.status },
    after: { status: view.status },
  });
  return view;
};

// The purchase records of the Business. Needs the `supplier` permission.
const listPurchaseRecordsIn = async (
  context: Context,
): Promise<PurchaseRecordListPage> => {
  if (!(await canOpenModule(context, 'supplier')))
    throw new ModuleAccessError(403, NO_ACCESS);
  const links = await context.tx
    .select({ skuId: skuSupplier.skuId, supplierId: skuSupplier.supplierId })
    .from(skuSupplier)
    .where(
      and(
        eq(skuSupplier.businessId, context.businessId),
        eq(skuSupplier.isMain, true),
      ),
    );
  return {
    records: await readRecords(context),
    mainSuppliers: Object.fromEntries(
      links.map(link => [link.skuId, link.supplierId]),
    ),
  };
};

// Creates a purchase record in "Waiting for delivery" (Admin only).
export const createPurchaseRecord = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: CreatePurchaseRecordInput,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context => createPurchaseRecordIn(context, input));

// Changes a waiting record (Admin only).
export const updatePurchaseRecord = (
  db: TenantDatabase,
  scope: BusinessScope,
  recordId: string,
  input: CreatePurchaseRecordInput,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context =>
    updatePurchaseRecordIn(context, recordId, input),
  );

// Cancels a waiting record (Admin only).
export const cancelPurchaseRecord = (
  db: TenantDatabase,
  scope: BusinessScope,
  recordId: string,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context => cancelPurchaseRecordIn(context, recordId));

// The purchase records of the Business. Needs the `supplier` permission.
export const listPurchaseRecords = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<PurchaseRecordListPage> =>
  withBusiness(db, scope, context => listPurchaseRecordsIn(context));

// The incoming quantity per item: the stock quantity of the lines of waiting records
// (Q-PUR-1). Cancelled records count for nothing.
export const waitingQuantityBySku = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<Record<string, number>> =>
  withBusiness(db, scope, async context => {
    const rows = await context.tx
      .select({
        skuId: purchaseRecordLine.skuId,
        quantity: sql<number>`sum(${purchaseRecordLine.stockQuantity})::int`,
      })
      .from(purchaseRecordLine)
      .innerJoin(
        purchaseRecord,
        and(
          eq(purchaseRecord.businessId, purchaseRecordLine.businessId),
          eq(purchaseRecord.id, purchaseRecordLine.recordId),
        ),
      )
      .where(
        and(
          eq(purchaseRecordLine.businessId, context.businessId),
          eq(purchaseRecord.status, 'waiting'),
        ),
      )
      .groupBy(purchaseRecordLine.skuId);
    return Object.fromEntries(rows.map(row => [row.skuId, row.quantity]));
  });
