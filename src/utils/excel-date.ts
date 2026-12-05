import { APP_UTC_OFFSET } from '@/constants';

// An Excel date cell read as an order time in Vietnam time (spec Q-IMP-7). The
// whole part counts days from 30 December 1899, the fraction is the time of day.
// Day numbers below 61 fall in Excel's fake 1900 calendar, so they are refused.

const EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const FIRST_DAY = 61; // 1 March 1900
const LAST_DAY = 2_958_465; // 31 December 9999

const pad = (value: number) => String(value).padStart(2, '0');

// The `yyyy-mm-ddThh:mm:ss+07:00` text of an Excel day number, or `null`.
export const parseExcelDate = (serial: number): string | null => {
  if (!Number.isFinite(serial) || serial < FIRST_DAY || serial > LAST_DAY) {
    return null;
  }
  // Whole seconds from the epoch: rounding first lets 23:59:59.6 roll to the next day.
  const seconds = Math.round(serial * 86_400);
  const day = Math.floor(seconds / 86_400);
  const secondsOfDay = seconds - day * 86_400;
  const date = new Date(EPOCH_MS + day * DAY_MS);
  const hours = Math.floor(secondsOfDay / 3600);
  const minutes = Math.floor((secondsOfDay % 3600) / 60);
  const secs = secondsOfDay % 60;

  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(hours)}:${pad(minutes)}:${pad(secs)}${APP_UTC_OFFSET}`;
};
