import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import {
  MANUAL_ENTRY_SOURCE_CODE,
  type OrderOutcome,
  type ShopPlatformCode,
} from '@/constants';
import type { BusinessScope, OrderDetail, OrderStatus } from '@/types';
import { orderLineValue, orderSource } from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import { orderLine, salesOrder, shop } from './database/tables';

// The order detail (T-55): one order with its lines, read inside `withBusiness`, so the
// Business filter and RLS both apply. Another Business's order reads as not found.
export const loadOrderDetail = (
  db: TenantDatabase,
  scope: BusinessScope,
  orderId: string,
): Promise<OrderDetail | null> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const [found] = await tx
      .select()
      .from(salesOrder)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(
        and(eq(salesOrder.businessId, businessId), eq(salesOrder.id, orderId)),
      );
    if (!found) return null;

    const { sales_order: order, shop: owner } = found;
    const lines = await tx
      .select()
      .from(orderLine)
      .where(
        and(
          eq(orderLine.businessId, businessId),
          eq(orderLine.salesOrderId, order.id),
        ),
      )
      .orderBy(asc(orderLine.lineNo));

    return {
      orderId: order.id,
      platformOrderId: order.platformOrderId,
      platform: owner.platformCode as ShopPlatformCode,
      shopName: owner.name,
      orderTime: order.orderTime.toISOString(),
      status: order.status as OrderStatus,
      outcome: order.outcome as OrderOutcome,
      substatus: order.substatus,
      cancelReturnType: order.cancelReturnType,
      cancelledBy: order.cancelledBy,
      cancelReason: order.cancelReason,
      recipientProvince: order.recipientProvince,
      paymentMethod: order.paymentMethod,
      source: orderSource({
        isManual: order.sourceCode === MANUAL_ENTRY_SOURCE_CODE,
        creatorHandle: order.creatorHandle,
        shopName: owner.name,
      }),
      lines: lines.map(line => ({
        sku: line.sku,
        productName: line.productName,
        quantity: line.quantity,
        price: line.unitPrice,
        discount: line.discount,
        value: orderLineValue({
          quantity: line.quantity,
          price: line.unitPrice,
          discount: line.discount,
        }),
      })),
    };
  });
