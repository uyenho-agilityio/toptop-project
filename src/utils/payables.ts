import { PAYABLE_DUE_SOON_DAYS } from '@/constants';
import { amountOwed } from './payment-status';

// Payables and payments due (T-80, spec m3-suppliers, Q-PAY-3). Only received records count.
// Due soon: a due date today to today + 7 days. Overdue: a due date before today. A record
// with no due date counts only in "still owed".
// Days are "YYYY-MM-DD" in the app's time zone (the caller passes today).

export type PayableRecord = {
  status: string;
  total: number;
  depositAmount: number;
  dueDate: string | null;
  payments: { amount: number; cancelledAt: string | null }[];
};

export type PayableFigure = { amount: number; count: number };

export type PayablesSummary = {
  owed: PayableFigure;
  dueSoon: PayableFigure;
  overdue: PayableFigure;
};

const NOTHING: PayableFigure = { amount: 0, count: 0 };

const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const addTo = (figure: PayableFigure, amount: number): PayableFigure => ({
  amount: figure.amount + amount,
  count: figure.count + 1,
});

const dueBucket = (
  dueDate: string | null,
  today: string,
  dueSoonLast: string,
): 'none' | 'overdue' | 'due_soon' | 'later' => {
  if (dueDate === null) return 'none';
  if (dueDate < today) return 'overdue';
  if (dueDate <= dueSoonLast) return 'due_soon';
  return 'later';
};

export const calculatePayables = (
  records: PayableRecord[],
  today: string,
): PayablesSummary => {
  const dueSoonLast = addDays(today, PAYABLE_DUE_SOON_DAYS);

  return records.reduce<PayablesSummary>(
    (summary, current) => {
      if (current.status !== 'received') return summary;

      const owed = amountOwed(current);
      if (owed === 0) return summary;

      const withOwed = { ...summary, owed: addTo(summary.owed, owed) };

      switch (dueBucket(current.dueDate, today, dueSoonLast)) {
        case 'overdue':
          return { ...withOwed, overdue: addTo(withOwed.overdue, owed) };
        case 'due_soon':
          return { ...withOwed, dueSoon: addTo(withOwed.dueSoon, owed) };
        default:
          return withOwed;
      }
    },
    { owed: NOTHING, dueSoon: NOTHING, overdue: NOTHING },
  );
};
