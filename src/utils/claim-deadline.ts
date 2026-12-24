import { APP_UTC_OFFSET, CLAIM_DUE_SOON_HOURS } from '@/constants';

// The claim deadline (T-143, spec m4-sales.md Q-CLM-1 and Q-CLM-2). The start is the order's
// Cancelled Time from the file (the returned or cancelled time); without a readable one, the
// order time is used. The deadline is an estimate in both cases, shown as one.

const MS_PER_HOUR = 60 * 60 * 1000;

// The file's time: "YYYY-MM-DD HH:mm" or "YYYY-MM-DD HH:mm:ss", in Vietnam time.
const FILE_TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)$/;

const parseFileTime = (value: unknown): Date | undefined => {
  if (typeof value !== 'string') return undefined;
  const match = FILE_TIME.exec(value.trim());
  if (!match) return undefined;
  const seconds = match[2].length === 5 ? ':00' : '';
  const time = new Date(`${match[1]}T${match[2]}${seconds}${APP_UTC_OFFSET}`);
  return Number.isNaN(time.getTime()) ? undefined : time;
};

/** The start of the claim window, and whether it fell back to the order time. */
export const claimStartOf = (
  raw: Record<string, unknown> | null,
  orderTime: Date,
): { start: Date; fromOrderTime: boolean } => {
  const cancelled = parseFileTime(raw?.['Cancelled Time']);
  return cancelled
    ? { start: cancelled, fromOrderTime: false }
    : { start: orderTime, fromOrderTime: true };
};

/** The deadline: the start plus the Response window in hours. */
export const deadlineOf = (start: Date, hours: number): Date =>
  new Date(start.getTime() + hours * MS_PER_HOUR);

/** Hours from `now` to the deadline; negative once it has passed. */
export const hoursLeft = (deadline: Date, now: Date): number =>
  (deadline.getTime() - now.getTime()) / MS_PER_HOUR;

/** True while the claim is still open and less than the due-soon hours are left. */
export const isDueSoon = (left: number): boolean =>
  left > 0 && left < CLAIM_DUE_SOON_HOURS;
