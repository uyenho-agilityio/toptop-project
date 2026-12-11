import { describe, expect, it } from 'vitest';
import { calculatePayables } from '../payables';

// Payables and payments due (T-80, spec m3-suppliers, Q-PAY-3). Only received records count.
// Due soon: 7 days or less before the due date (today to today + 7, inclusive). Overdue: past
// the due date with an amount still owed.  Today is fixed in these tests: 2026-12-11 (Asia/Ho_Chi_Minh).

const TODAY = '2026-12-11';

const record = (overrides: Record<string, unknown> = {}) => ({
  status: 'received',
  total: 100000,
  depositAmount: 0,
  dueDate: null,
  payments: [],
  ...overrides,
});

describe('payables', () => {
  it('should add up the amount still owed on received records', () => {
    const result = calculatePayables(
      [record({ total: 100000 }), record({ total: 50000 })],
      TODAY,
    );

    expect(result.owed).toEqual({ amount: 150000, count: 2 });
  });

  it('should leave out waiting records, deposit included', () => {
    const result = calculatePayables(
      [record({ status: 'waiting', total: 100000, depositAmount: 20000 })],
      TODAY,
    );

    expect(result.owed).toEqual({ amount: 0, count: 0 });
  });

  it('should count a record in still owed without a due date and in no other figure', () => {
    const result = calculatePayables([record({ dueDate: null })], TODAY);

    expect(result.owed).toEqual({ amount: 100000, count: 1 });
    expect(result.dueSoon).toEqual({ amount: 0, count: 0 });
    expect(result.overdue).toEqual({ amount: 0, count: 0 });
  });

  it('should count due soon for a due date today and up to 7 days ahead', () => {
    const result = calculatePayables(
      [
        record({ dueDate: '2026-12-11', total: 10000 }),
        record({ dueDate: '2026-12-18', total: 20000 }),
      ],
      TODAY,
    );

    expect(result.dueSoon).toEqual({ amount: 30000, count: 2 });
    expect(result.overdue).toEqual({ amount: 0, count: 0 });
  });

  it('should not count due soon for a due date 8 days ahead', () => {
    const result = calculatePayables(
      [record({ dueDate: '2026-12-19', total: 10000 })],
      TODAY,
    );

    expect(result.dueSoon).toEqual({ amount: 0, count: 0 });
    expect(result.owed).toEqual({ amount: 10000, count: 1 });
  });

  it('should count overdue for a due date before today that still has an amount owed', () => {
    const result = calculatePayables(
      [record({ dueDate: '2026-12-10', total: 30000 })],
      TODAY,
    );

    expect(result.overdue).toEqual({ amount: 30000, count: 1 });
    expect(result.dueSoon).toEqual({ amount: 0, count: 0 });
  });

  it('should keep due soon and overdue apart', () => {
    const result = calculatePayables(
      [
        record({ dueDate: '2026-12-09', total: 5000 }),
        record({ dueDate: '2026-12-12', total: 7000 }),
      ],
      TODAY,
    );

    expect(result.overdue).toEqual({ amount: 5000, count: 1 });
    expect(result.dueSoon).toEqual({ amount: 7000, count: 1 });
    expect(result.owed).toEqual({ amount: 12000, count: 2 });
  });

  it('should count a cancelled payment again in the amount owed', () => {
    const result = calculatePayables(
      [
        record({
          total: 100000,
          dueDate: '2026-12-20',
          payments: [
            { amount: 40000, cancelledAt: null },
            { amount: 60000, cancelledAt: '2026-12-10T08:00:00Z' },
          ],
        }),
      ],
      TODAY,
    );

    expect(result.owed).toEqual({ amount: 60000, count: 1 });
  });

  it('should leave a fully paid record out of every figure', () => {
    const result = calculatePayables(
      [
        record({
          total: 100000,
          dueDate: '2026-12-01',
          payments: [{ amount: 100000, cancelledAt: null }],
        }),
      ],
      TODAY,
    );

    expect(result.owed).toEqual({ amount: 0, count: 0 });
    expect(result.overdue).toEqual({ amount: 0, count: 0 });
  });
});
