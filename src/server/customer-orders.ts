import 'server-only';

import { and, eq, isNotNull } from 'drizzle-orm';
import type { BusinessScope } from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { orderLine, salesOrder, shop } from './database/tables';

// The keyed orders of a Business, shared by the customer cohort (T-150) and RFM and CLV (T-151),
// spec m4-customers Q-CUS-1 to Q-CUS-6. One row per order that has a buyer key, with every
// outcome: each reader chooses the outcomes it counts. The value of an order is the sum of its
// lines, each quantity x unit price - discount (Q-ENG-4). The first SKU is the SKU of the lowest
// line number. The buyer key never leaves the server.

export type KeyedOrderRow = {
  id: string;
  buyerKey: string | null;
  orderTime: Date;
  outcome: string;
  platformCode: string;
  shopId: string;
  value: number;
  firstSku: string | null;
};

export const loadKeyedOrderRows = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<KeyedOrderRow[]> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const keyed = await tx
      .select({
        id: salesOrder.id,
        buyerKey: salesOrder.buyerKey,
        orderTime: salesOrder.orderTime,
        outcome: salesOrder.outcome,
        platformCode: shop.platformCode,
        shopId: salesOrder.shopId,
      })
      .from(salesOrder)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          isNotNull(salesOrder.buyerKey),
        ),
      );

    const lines = await tx
      .select({
        salesOrderId: orderLine.salesOrderId,
        lineNo: orderLine.lineNo,
        sku: orderLine.sku,
        quantity: orderLine.quantity,
        unitPrice: orderLine.unitPrice,
        discount: orderLine.discount,
      })
      .from(orderLine)
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .where(
        and(
          eq(orderLine.businessId, businessId),
          isNotNull(salesOrder.buyerKey),
        ),
      );

    const value = new Map<string, number>();
    const first = new Map<string, { lineNo: number; sku: string }>();
    lines.forEach(line => {
      value.set(
        line.salesOrderId,
        (value.get(line.salesOrderId) ?? 0) +
          line.quantity * line.unitPrice -
          line.discount,
      );
      const current = first.get(line.salesOrderId);
      if (!current || line.lineNo < current.lineNo)
        first.set(line.salesOrderId, { lineNo: line.lineNo, sku: line.sku });
    });

    return keyed.map(row => ({
      ...row,
      value: value.get(row.id) ?? 0,
      firstSku: first.get(row.id)?.sku ?? null,
    }));
  });
