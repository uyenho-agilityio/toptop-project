import { APP_TIME_ZONE } from '@/constants';

// Expiry status of a lot against today (T-68, spec Q-TRK-3). Dates are `yyyy-mm-dd` in the
// app's calendar. A lot is `expiring` on its expiry day and up to `warnDays` before it.

export type ExpiryStatus = 'expired' | 'expiring' | 'ok';

const DAY_MS = 24 * 60 * 60 * 1000;

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );

export const expiryStatus = (
  expiresOn: string,
  today: string,
  warnDays: number,
): ExpiryStatus => {
  const daysLeft = daysBetween(today, expiresOn);
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= warnDays) return 'expiring';
  return 'ok';
};

// Stock on hand less the balance of expired lots, never below zero (P-STK-1; Q-TRK-3).
export const sellableQuantity = (stock: number, expiredBalance: number) =>
  Math.max(0, stock - expiredBalance);

// Today as `yyyy-mm-dd` in the app's calendar (APP_TIME_ZONE). Client and server both use it.
export const appDate = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: APP_TIME_ZONE }).format(now);
