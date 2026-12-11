import 'server-only';

import { z } from 'zod';
import {
  cancelPaymentInputSchema,
  createPurchaseRecordInputSchema,
  receiveRecordInputSchema,
  recordPaymentInputSchema,
} from '@/schemas';
import type { PurchaseItemOption, PurchaseRecordListPage } from '@/types';
import {
  cancelPurchaseRecord,
  createPurchaseRecord,
  listPurchaseRecords,
  PurchaseRecordError,
  updatePurchaseRecord,
} from './purchase-records';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { listInventoryItems } from './inventory-items';
import { ModuleAccessError } from './module-access';
import { cancelPayment, recordPayment } from './purchase-payments';
import { receiveRecord } from './purchase-receive';

// The purchase record API (T-77). Each function runs for an account that has passed its
// route's permission check (Admin); it resolves the caller's Business, runs the service
// and turns its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof PurchaseRecordError ||
      error instanceof ModuleAccessError
    )
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

const NOT_FOUND = 'Purchase record not found';
const PAYMENT_NOT_FOUND = 'Payment not found';
const INVALID = 'Check the purchase record: a value is not valid';

// Adds a purchase record. The body is validated with the same schema as the form; a value
// the schema refuses answers 400.
export const createPurchaseRecordRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = createPurchaseRecordInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: INVALID }, 400);

    const record = await withDb(async db =>
      createPurchaseRecord(
        db,
        await invitationScopeFor(db, userId),
        parsed.data,
      ),
    );
    return json(record, 201);
  });

// Changes a waiting record (Admin only).
export const updatePurchaseRecordRoute = (
  userId: string,
  recordId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(recordId).success)
      return json({ error: NOT_FOUND }, 404);
    const parsed = createPurchaseRecordInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: INVALID }, 400);

    const record = await withDb(async db =>
      updatePurchaseRecord(
        db,
        await invitationScopeFor(db, userId),
        recordId,
        parsed.data,
      ),
    );
    return json(record);
  });

// Confirms the delivery of a waiting record (T-79, Admin only). The body is validated with
// the schema of the form; the server checks the quantities, lots and the record status.
export const receiveRecordRoute = (
  userId: string,
  recordId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(recordId).success)
      return json({ error: NOT_FOUND }, 404);
    const parsed = receiveRecordInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: INVALID }, 400);

    const record = await withDb(async db =>
      receiveRecord(
        db,
        await invitationScopeFor(db, userId),
        recordId,
        parsed.data,
      ),
    );
    return json(record);
  });

// Cancels a waiting record (Admin only). The record is kept.
export const cancelPurchaseRecordRoute = (userId: string, recordId: string) =>
  answer(async () => {
    if (!z.uuid().safeParse(recordId).success)
      return json({ error: NOT_FOUND }, 404);

    const record = await withDb(async db =>
      cancelPurchaseRecord(db, await invitationScopeFor(db, userId), recordId),
    );
    return json(record);
  });

// Records a payment on a waiting record (T-78, Admin only). The body is validated with the
// schema of the form; the server checks the date and the amount owed.
export const recordPaymentRoute = (
  userId: string,
  recordId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(recordId).success)
      return json({ error: NOT_FOUND }, 404);
    const parsed = recordPaymentInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: INVALID }, 400);

    const record = await withDb(async db =>
      recordPayment(
        db,
        await invitationScopeFor(db, userId),
        recordId,
        parsed.data,
      ),
    );
    return json(record, 201);
  });

// Cancels a payment with a reason (T-78, Admin only). The payment is kept.
export const cancelPaymentRoute = (
  userId: string,
  recordId: string,
  paymentId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(recordId).success)
      return json({ error: NOT_FOUND }, 404);
    if (!z.uuid().safeParse(paymentId).success)
      return json({ error: PAYMENT_NOT_FOUND }, 404);
    const parsed = cancelPaymentInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: INVALID }, 400);

    const record = await withDb(async db =>
      cancelPayment(
        db,
        await invitationScopeFor(db, userId),
        recordId,
        paymentId,
        parsed.data,
      ),
    );
    return json(record);
  });

// The purchase records of the Suppliers tab. The list needs the `supplier` permission
// (checked in the service).
export const loadPurchaseRecordPage = (
  userId: string,
): Promise<PurchaseRecordListPage> =>
  withDb(async db =>
    listPurchaseRecords(db, await invitationScopeFor(db, userId)),
  );

// The active items the purchase form can choose, with their purchase unit.
export const loadPurchaseItemOptions = (
  userId: string,
): Promise<PurchaseItemOption[]> =>
  withDb(async db => {
    const page = await listInventoryItems(
      db,
      await invitationScopeFor(db, userId),
    );
    return page.items
      .filter(item => item.status === 'active')
      .map(item => ({
        skuId: item.id,
        code: item.code,
        name: item.variant ? `${item.name} ${item.variant}` : item.name,
        unit: item.unit,
        purchaseUnit: item.purchaseUnit,
      }));
  });
