import 'server-only';

import { and, asc, eq, sql } from 'drizzle-orm';
import { resolveReturnInputSchema } from '@/schemas';
import type { BusinessScope, PageRequest, WaitingReturnPage } from '@/types';
import { isWaitingTooLong, pagingFor } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  orderLine,
  salesOrder,
  sku,
  stockLocation,
  stockMovement,
  stockReturn,
} from './database/tables';
import { canOpenModule, isAdmin } from './module-access';
import { addStockValue, valueOfReturnedUnits } from './stock-movements';
import { SerialError, serialSkuIdsIn, settleReturnSerials } from './serials';

// Returns awaiting receipt (T-73, spec m3-inventory Q-STK-5, P-STK-2). Sellable posts a
// return line that adds the units back; Damaged and Not received add nothing. Every
// function runs inside `withBusiness`, so it only sees the caller's Business.

export class StockReturnError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'StockReturnError';
  }
}

// Today's date in Vietnam time (UTC+7), the day a return takes effect.
const todayInVietnam = (now: Date) =>
  new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const requireAdmin = async (context: BusinessContext) => {
  if (!(await isAdmin(context)))
    throw new StockReturnError(403, 'Only an Admin can choose a return');
};

// The returns still awaiting receipt, oldest first. Users may read the list (read-only).
export const listWaitingReturns = (
  db: TenantDatabase,
  scope: BusinessScope,
  request: PageRequest,
): Promise<WaitingReturnPage> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId } = context;
    if (!(await canOpenModule(context, 'inventory')))
      throw new StockReturnError(403, 'No access to the inventory');

    const [{ total }] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(stockReturn)
      .innerJoin(
        orderLine,
        and(
          eq(orderLine.businessId, stockReturn.businessId),
          eq(orderLine.id, stockReturn.orderLineId),
        ),
      )
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .innerJoin(
        sku,
        and(
          eq(sku.businessId, stockReturn.businessId),
          eq(sku.id, stockReturn.skuId),
        ),
      )
      .where(
        and(
          eq(stockReturn.businessId, businessId),
          eq(stockReturn.state, 'awaiting'),
        ),
      );
    const paging = pagingFor(total, request.page, request.pageSize);

    const rows = await tx
      .select({
        id: stockReturn.id,
        skuId: stockReturn.skuId,
        skuCode: sku.code,
        platformOrderId: salesOrder.platformOrderId,
        quantity: stockReturn.quantity,
        createdAt: stockReturn.createdAt,
      })
      .from(stockReturn)
      .innerJoin(
        orderLine,
        and(
          eq(orderLine.businessId, stockReturn.businessId),
          eq(orderLine.id, stockReturn.orderLineId),
        ),
      )
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .innerJoin(
        sku,
        and(
          eq(sku.businessId, stockReturn.businessId),
          eq(sku.id, stockReturn.skuId),
        ),
      )
      .where(
        and(
          eq(stockReturn.businessId, businessId),
          eq(stockReturn.state, 'awaiting'),
        ),
      )
      .orderBy(asc(stockReturn.createdAt), asc(stockReturn.id))
      .limit(paging.pageSize)
      .offset((paging.page - 1) * paging.pageSize);

    const now = new Date();
    const serialSkus = await serialSkuIdsIn(
      context,
      rows.map(row => row.skuId),
    );
    const returns = rows.map(row => ({
      id: row.id,
      skuId: row.skuId,
      skuCode: row.skuCode,
      platformOrderId: row.platformOrderId,
      quantity: row.quantity,
      createdAt: row.createdAt.toISOString(),
      isLongWait: isWaitingTooLong(row.createdAt, now),
      isSerial: serialSkus.has(row.skuId),
    }));
    return { returns, paging };
  });

// The Admin's choice for a waiting return (Q-STK-5). Only an awaiting return can be
// resolved; a second choice is refused.
export const resolveReturn = (
  db: TenantDatabase,
  scope: BusinessScope,
  returnId: string,
  rawInput: unknown,
): Promise<void> =>
  withBusiness(db, scope, async context => {
    await requireAdmin(context);
    const input = resolveReturnInputSchema.safeParse(rawInput);
    if (!input.success)
      throw new StockReturnError(
        422,
        input.error.issues[0]?.message ?? 'Invalid choice',
      );
    const { tx, businessId, userId } = context;
    const { choice, reasonCode, note } = input.data;

    // The state moves first, on a row that is still awaiting: a concurrent second choice
    // waits for the first and then finds nothing to change, so no restock is posted twice.
    const [row] = await tx
      .update(stockReturn)
      .set({
        state: choice,
        reasonCode: choice === 'damaged' ? (reasonCode ?? null) : null,
        note: choice === 'damaged' ? (note ?? null) : null,
        resolvedBy: userId,
        resolvedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(stockReturn.businessId, businessId),
          eq(stockReturn.id, returnId),
          eq(stockReturn.state, 'awaiting'),
        ),
      )
      .returning();
    if (!row) {
      const [existing] = await tx
        .select({ id: stockReturn.id })
        .from(stockReturn)
        .where(
          and(
            eq(stockReturn.businessId, businessId),
            eq(stockReturn.id, returnId),
          ),
        )
        .limit(1);
      if (!existing) throw new StockReturnError(404, 'Return not found');
      throw new StockReturnError(409, 'This return is already resolved');
    }

    // The exact serials of a serial item are settled first (T-136); a refusal rolls back the
    // state change, so the return stays awaiting.
    if (choice === 'sellable' || choice === 'damaged') {
      try {
        await settleReturnSerials(context, {
          orderLineId: row.orderLineId,
          skuId: row.skuId,
          quantity: row.quantity,
          choice,
          serials: input.data.serials,
        });
      } catch (error) {
        if (error instanceof SerialError)
          throw new StockReturnError(error.status, error.message);
        throw error;
      }
    }

    if (choice === 'sellable') {
      const [location] = await tx
        .select({ id: stockLocation.id })
        .from(stockLocation)
        .where(
          and(
            eq(stockLocation.businessId, businessId),
            eq(stockLocation.isDefault, true),
          ),
        )
        .limit(1);
      if (!location)
        throw new StockReturnError(500, 'No default stock location');
      // A returned unit comes back at the cost it left at (T-79, P-VAL-1).
      const value = await valueOfReturnedUnits(
        context,
        row.orderLineId,
        row.skuId,
        row.quantity,
      );
      await tx.insert(stockMovement).values({
        businessId,
        skuId: row.skuId,
        locationId: location.id,
        orderLineId: row.orderLineId,
        movementType: 'return_restock',
        quantity: row.quantity,
        effectiveDate: todayInVietnam(new Date()),
        createdBy: userId,
        value,
      });
      await addStockValue(context, row.skuId, value);
    }
  });
