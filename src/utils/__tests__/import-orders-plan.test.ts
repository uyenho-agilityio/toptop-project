import { describe, expect, it } from 'vitest';
import type { IncomingOrder, StoredOrder } from '@/types';
import { planOrderImport } from '../import-orders-plan';

// The plan of an orders import, before anything is written (spec Q-DUP-1, Q-DUP-2):
// each row is new, updated or unchanged; a stored line missing from the file is kept
// and counted as not in this file.
const header = { status: 'shipping', orderTime: '2026-12-01T02:00:00.000Z' };
const outcome = {
  substatus: null,
  cancelReturnType: null,
  cancelledBy: null,
  cancelReason: null,
  recipientProvince: null,
  paymentMethod: 'cod' as const,
  outcome: 'valid' as const,
};
const fields = {
  productName: 'Fake A',
  quantity: 2,
  unitPrice: 100000,
  discount: 0,
};

const incomingOrder = (
  overrides: Partial<IncomingOrder> = {},
): IncomingOrder => ({
  platformOrderId: 'FAKE-1001',
  header,
  outcome,
  creatorHandle: null,
  orderChannel: null,
  buyerUsername: null,
  lines: [
    {
      row: 3,
      key: 'FAKE-1001|9000000001|',
      sku: '9000000001',
      variation: null,
      fields,
      raw: {},
    },
  ],
  ...overrides,
});

const storedOrder = (overrides: Partial<StoredOrder> = {}): StoredOrder => ({
  id: 'order-1',
  platformOrderId: 'FAKE-1001',
  header,
  lines: [
    {
      id: 'line-1',
      lineNo: 1,
      key: 'FAKE-1001|9000000001|',
      fields,
    },
  ],
  ...overrides,
});

describe('planOrderImport', () => {
  it('should plan a new order with its lines numbered from 1', () => {
    const plan = planOrderImport([incomingOrder()], []);

    expect(plan.orders[0].storedId).toBeNull();
    expect(plan.orders[0].lines.map(l => [l.change, l.lineNo])).toEqual([
      ['new', 1],
    ]);
    expect(plan.counts).toEqual({
      total: 1,
      new: 1,
      updated: 0,
      unchanged: 0,
      notInFile: 0,
    });
  });

  it('should plan a stored row with the same values as unchanged', () => {
    const plan = planOrderImport([incomingOrder()], [storedOrder()]);

    expect(plan.orders[0].lines[0].change).toBe('unchanged');
    expect(plan.orders[0].headerChanged).toBe(false);
    expect(plan.counts.unchanged).toBe(1);
  });

  it('should plan a stored row with a changed quantity as updated', () => {
    const changed = incomingOrder({
      lines: [
        {
          ...incomingOrder().lines[0],
          fields: { ...fields, quantity: 3 },
        },
      ],
    });
    const plan = planOrderImport([changed], [storedOrder()]);

    expect(plan.orders[0].lines[0]).toMatchObject({
      change: 'updated',
      storedId: 'line-1',
      lineNo: 1,
    });
  });

  it('should keep the stored header and values of an updated row, for the preview', () => {
    const changed = incomingOrder({
      lines: [
        {
          ...incomingOrder().lines[0],
          fields: { ...fields, quantity: 3 },
        },
      ],
    });
    const plan = planOrderImport([changed], [storedOrder()]);

    expect(plan.orders[0].lines[0].stored).toEqual({ header, fields });
  });

  it('should keep no stored values for a new row', () => {
    const plan = planOrderImport([incomingOrder()], []);

    expect(plan.orders[0].lines[0].stored).toBeNull();
  });

  it('should mark every row of an order as updated when its status changed', () => {
    const moved = incomingOrder({
      header: { ...header, status: 'completed' },
    });
    const plan = planOrderImport([moved], [storedOrder()]);

    expect(plan.orders[0].headerChanged).toBe(true);
    expect(plan.orders[0].lines[0].change).toBe('updated');
  });

  it('should add a new line to a stored order with the next line number', () => {
    const extra = incomingOrder({
      lines: [
        ...incomingOrder().lines,
        {
          row: 4,
          key: 'FAKE-1001|9000000002|',
          sku: '9000000002',
          variation: null,
          fields,
          raw: {},
        },
      ],
    });
    const plan = planOrderImport([extra], [storedOrder()]);

    expect(plan.orders[0].lines.map(l => [l.change, l.lineNo])).toEqual([
      ['unchanged', 1],
      ['new', 2],
    ]);
  });

  it('should keep a stored line the file no longer has and count it as not in this file', () => {
    const plan = planOrderImport(
      [incomingOrder({ lines: [] })],
      [storedOrder()],
    );

    expect(plan.orders[0].notInFile.map(l => l.id)).toEqual(['line-1']);
    expect(plan.counts.notInFile).toBe(1);
  });

  it('should leave stored orders the file does not mention out of the plan', () => {
    const plan = planOrderImport(
      [incomingOrder()],
      [storedOrder({ id: 'order-2', platformOrderId: 'FAKE-9999' })],
    );

    expect(plan.orders).toHaveLength(1);
    expect(plan.counts.notInFile).toBe(0);
  });
});
