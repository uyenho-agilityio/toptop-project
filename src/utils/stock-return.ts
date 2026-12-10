import { RETURN_WAIT_DAYS } from '@/constants';

const DAY_MS = 24 * 60 * 60 * 1000;

// True when a return has waited more than RETURN_WAIT_DAYS (spec P-STK-2).
export const isWaitingTooLong = (createdAt: Date, now: Date) =>
  now.getTime() - createdAt.getTime() > RETURN_WAIT_DAYS * DAY_MS;
