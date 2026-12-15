import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';
import { CUSTOM_PERIOD, type PurchaseRecordStatus } from '@/constants';
import type { SupplierAnalysisQuery } from '@/schemas';
import type {
  BusinessScope,
  SupplierAnalysis,
  SupplierValueRow,
} from '@/types';
import {
  calculatePayables,
  getCustomPeriodRange,
  getPeriodRange,
  isDayInRange,
  latestPurchaseRows,
  paginate,
  priceHistoryRows,
  valueBySupplierRows,
  vietnamToday,
  type DayRange,
  type PayableRecord,
} from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import {
  product,
  purchasePayment,
  purchaseRecord,
  purchaseRecordLine,
  sku,
  supplier,
} from './database/tables';
import { canOpenModule, ModuleAccessError } from './module-access';

// The supplier analysis (T-81, spec m3-suppliers "Analysis", Q-PERM-2, Q-PERM-3). Reads run
// inside `withBusiness`, so another Business's records never appear. The whole analysis needs
// the `supplier` permission; a User without it is refused before any money figure is read.
//
// The rules: the purchase value and the latest purchases follow the period (order date). A
// received record is worth its received quantity times its unit price; a waiting record is
// incoming at its total. What is still owed is a current figure (as in the payables, T-80).

const NO_ACCESS = 'No access to the suppliers';

// The line of a record that is worth money: the quantity that arrived times the unit price.
const receivedValue = (
  lines: readonly {
    recordId: string;
    unitPrice: number;
    receivedQuantity: number | null;
  }[],
  recordId: string,
) =>
  lines
    .filter(line => line.recordId === recordId)
    .reduce(
      (sum, line) => sum + (line.receivedQuantity ?? 0) * line.unitPrice,
      0,
    );

const rangeFor = (query: SupplierAnalysisQuery, today: string): DayRange =>
  query.period === CUSTOM_PERIOD
    ? getCustomPeriodRange(query.from, query.to, today).current
    : getPeriodRange(query.period, today).current;

export const readSupplierAnalysis = (
  db: TenantDatabase,
  scope: BusinessScope,
  query: SupplierAnalysisQuery,
  now: Date = new Date(),
): Promise<SupplierAnalysis> =>
  withBusiness(db, scope, async (context): Promise<SupplierAnalysis> => {
    if (!(await canOpenModule(context, 'supplier')))
      throw new ModuleAccessError(403, NO_ACCESS);

    const today = vietnamToday(now);
    const range = rangeFor(query, today);

    const records = await context.tx
      .select({
        id: purchaseRecord.id,
        supplierId: purchaseRecord.supplierId,
        supplierName: supplier.name,
        number: purchaseRecord.number,
        status: purchaseRecord.status,
        orderDate: purchaseRecord.orderDate,
        dueDate: purchaseRecord.dueDate,
        depositAmount: purchaseRecord.depositAmount,
        total: purchaseRecord.total,
      })
      .from(purchaseRecord)
      .innerJoin(
        supplier,
        and(
          eq(supplier.businessId, purchaseRecord.businessId),
          eq(supplier.id, purchaseRecord.supplierId),
        ),
      )
      .where(eq(purchaseRecord.businessId, context.businessId));

    const lines = await context.tx
      .select({
        recordId: purchaseRecordLine.recordId,
        skuId: purchaseRecordLine.skuId,
        unitPrice: purchaseRecordLine.unitPrice,
        receivedQuantity: purchaseRecordLine.receivedQuantity,
        purchaseUnitName: purchaseRecordLine.purchaseUnitName,
      })
      .from(purchaseRecordLine)
      .where(eq(purchaseRecordLine.businessId, context.businessId));

    const payments = await context.tx
      .select({
        recordId: purchasePayment.recordId,
        amount: purchasePayment.amount,
        cancelledAt: purchasePayment.cancelledAt,
      })
      .from(purchasePayment)
      .where(eq(purchasePayment.businessId, context.businessId));

    // Cancelled records count for nothing; only waiting and received ones are live.
    const live = records.filter(
      record => record.status === 'received' || record.status === 'waiting',
    );
    const inPeriod = (record: { orderDate: string }) =>
      isDayInRange(record.orderDate, range);

    // What each record is worth (received value, or its total while waiting) and its payments.
    const worth = new Map(
      live.map(record => [
        record.id,
        record.status === 'received'
          ? receivedValue(lines, record.id)
          : record.total,
      ]),
    );
    const payableRecords = (subset: typeof live): PayableRecord[] =>
      subset.map(record => ({
        status: record.status as PurchaseRecordStatus,
        total: worth.get(record.id) ?? 0,
        depositAmount: record.depositAmount,
        dueDate: record.dueDate,
        payments: payments
          .filter(payment => payment.recordId === record.id)
          .map(payment => ({
            amount: payment.amount,
            cancelledAt:
              payment.cancelledAt === null
                ? null
                : payment.cancelledAt.toISOString(),
          })),
      }));

    // Figures. Current debt (owed, due soon, overdue) is not filtered by the period.
    const payables = calculatePayables(payableRecords(live), today);
    const received = live.filter(
      record => record.status === 'received' && inPeriod(record),
    );
    const waiting = live.filter(
      record => record.status === 'waiting' && inPeriod(record),
    );
    const sumOf = (subset: typeof live) =>
      subset.reduce((sum, record) => sum + (worth.get(record.id) ?? 0), 0);

    // By supplier: value in the period and what is still owed.
    const valueRows = valueBySupplierRows(
      received.map(record => ({
        supplierId: record.supplierId,
        supplierName: record.supplierName,
        orderDate: record.orderDate,
        value: worth.get(record.id) ?? 0,
      })),
    );
    const supplierIds = new Set(live.map(record => record.supplierId));
    const supplierRows: SupplierValueRow[] = [...supplierIds]
      .map(supplierId => {
        const own = live.filter(record => record.supplierId === supplierId);
        const value = valueRows.find(row => row.supplierId === supplierId);
        return {
          supplierId,
          supplierName: own[0].supplierName,
          value: value?.value ?? 0,
          owed: calculatePayables(payableRecords(own), today).owed.amount,
          lastOrderDate: value?.lastOrderDate ?? null,
        };
      })
      .filter(row => row.value > 0 || row.owed > 0)
      .sort(
        (a, b) =>
          b.value - a.value || a.supplierName.localeCompare(b.supplierName),
      );

    // Price history: the received unit prices of the chosen item in the period.
    const recordById = new Map(records.map(record => [record.id, record]));
    const receivedLines = lines.flatMap(line => {
      const record = recordById.get(line.recordId);
      if (!record || record.status !== 'received' || !inPeriod(record))
        return [];
      return [
        {
          skuId: line.skuId,
          recordNumber: record.number,
          orderDate: record.orderDate,
          supplierName: record.supplierName,
          unitPrice: line.unitPrice,
          purchaseUnitName: line.purchaseUnitName,
        },
      ];
    });
    const history = query.item
      ? paginate(
          priceHistoryRows(receivedLines, query.item),
          query.historyPage,
          query.historyPageSize,
        )
      : null;

    // Latest purchases: every record in the period that is not cancelled.
    const latest = paginate(
      latestPurchaseRows(
        live.filter(inPeriod).map(record => ({
          recordNumber: record.number,
          orderDate: record.orderDate,
          supplierName: record.supplierName,
          status: record.status as PurchaseRecordStatus,
          total: worth.get(record.id) ?? 0,
        })),
      ),
      query.latestPage,
      query.latestPageSize,
    );

    // The items picker of the price history: the items that have a received purchase line.
    const receivedSkuIds = [
      ...new Set(
        lines
          .filter(line => recordById.get(line.recordId)?.status === 'received')
          .map(line => line.skuId),
      ),
    ];
    const items =
      receivedSkuIds.length === 0
        ? []
        : await context.tx
            .select({ skuId: sku.id, code: sku.code, name: product.name })
            .from(sku)
            .innerJoin(
              product,
              and(
                eq(product.businessId, sku.businessId),
                eq(product.id, sku.productId),
              ),
            )
            .where(
              and(
                eq(sku.businessId, context.businessId),
                inArray(sku.id, receivedSkuIds),
              ),
            )
            .orderBy(asc(product.name), asc(sku.code));

    return {
      range,
      items,
      figures: {
        purchaseValue: { amount: sumOf(received), count: received.length },
        incoming: { amount: sumOf(waiting), count: waiting.length },
        owed: payables.owed,
        dueSoon: payables.dueSoon,
        overdue: payables.overdue,
      },
      suppliers: paginate(
        supplierRows,
        query.supplierPage,
        query.supplierPageSize,
      ),
      history,
      latest,
    };
  });
