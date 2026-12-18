import 'server-only';

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  APP_UTC_OFFSET,
  MANUAL_ENTRY_SOURCE_CODE,
  type OrderOutcome,
  type ShopPlatformCode,
} from '@/constants';
import type { OrderListSearch } from '@/schemas';
import type {
  BusinessScope,
  OrderListPage,
  OrderListRow,
  OrderStatus,
} from '@/types';
import { addDays, orderLineValue } from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import { orderLine, salesOrder, shop } from './database/tables';

// The order list (T-54): one row per order line, filtered, sorted and sliced on the
// server (Q-SAL-10). The read runs inside `withBusiness`, so the Business filter and
// RLS both apply.

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

// Escapes the LIKE wildcards so a search for "50%" matches that text only.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

const valueSql = () =>
  sql`${orderLine.quantity} * ${orderLine.unitPrice} - ${orderLine.discount}`;

const searchCondition = (text: string): SQL | undefined => {
  if (text === '') return undefined;
  const pattern = `%${escapeLike(text)}%`;
  return or(
    ilike(salesOrder.platformOrderId, pattern),
    ilike(orderLine.sku, pattern),
    ilike(orderLine.productName, pattern),
  );
};

const filterConditions = (
  businessId: string,
  query: OrderListSearch,
): (SQL | undefined)[] => [
  eq(salesOrder.businessId, businessId),
  searchCondition(query.q),
  query.platform ? eq(shop.platformCode, query.platform) : undefined,
  query.shop ? eq(salesOrder.shopId, query.shop) : undefined,
  query.status ? eq(salesOrder.status, query.status) : undefined,
  query.outcome ? eq(salesOrder.outcome, query.outcome) : undefined,
  query.cancelledBy ? eq(salesOrder.cancelledBy, query.cancelledBy) : undefined,
  query.from ? gte(salesOrder.orderTime, dayStart(query.from)) : undefined,
  query.to
    ? lt(salesOrder.orderTime, dayStart(addDays(query.to, 1)))
    : undefined,
];

const sortOrder = (query: OrderListSearch) => {
  const key =
    query.sort === 'date'
      ? salesOrder.orderTime
      : query.sort === 'quantity'
        ? orderLine.quantity
        : valueSql();
  const direction = query.dir === 'asc' ? asc : desc;
  // The order and its line break ties, so a page never repeats or skips a row.
  return [direction(key), asc(salesOrder.id), asc(orderLine.lineNo)];
};

/** One page of order lines for the Business, with the search, filters and sort of the URL. */
export const loadOrderListRows = (
  db: TenantDatabase,
  scope: BusinessScope,
  query: OrderListSearch,
): Promise<OrderListPage> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const where = and(...filterConditions(businessId, query));
    const joined = tx
      .select()
      .from(orderLine)
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      );

    const [{ total }] = await tx
      .select({ total: count() })
      .from(orderLine)
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(where);

    const rows = await joined
      .where(where)
      .orderBy(...sortOrder(query))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);

    return {
      rows: rows.map(
        ({
          order_line: line,
          sales_order: order,
          shop: owner,
        }): OrderListRow => ({
          lineId: line.id,
          orderId: order.id,
          platformOrderId: order.platformOrderId,
          platform: owner.platformCode as ShopPlatformCode,
          shopName: owner.name,
          orderTime: order.orderTime.toISOString(),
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
          status: order.status as OrderStatus,
          outcome: order.outcome as OrderOutcome,
          source:
            order.sourceCode === MANUAL_ENTRY_SOURCE_CODE ? 'manual' : 'file',
        }),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  });
