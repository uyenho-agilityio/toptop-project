import { APP_UTC_OFFSET } from '@/constants';

// Dates and times as the Admin types them or a file holds them (spec Q-IMP-7).
// A day is `d/m/yyyy` or `yyyy-mm-dd` and must exist in the calendar. An order
// time adds an optional `hh:mm[:ss]`, read in Vietnam time. Returns `null` when
// the text is not a valid day or time.

const DAY_DMY = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const DAY_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

const pad = (value: number) => String(value).padStart(2, '0');

// The `yyyy-mm-dd` text of a real calendar day, or `null` if it does not exist.
const toDay = (year: number, month: number, day: number): string | null => {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return exists ? `${year}-${pad(month)}-${pad(day)}` : null;
};

export const parseDayText = (text: string): string | null => {
  const value = text.trim();
  const dmy = DAY_DMY.exec(value);
  if (dmy) return toDay(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));

  const iso = DAY_ISO.exec(value);
  if (iso) return toDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  return null;
};

// `day` then an optional time after a space or `T`, as an ISO 8601 text with the
// Vietnam offset, e.g. `2026-12-02T10:30:00+07:00`. A day with no time is midnight.
export const parseVietnamTimeText = (text: string): string | null => {
  const [datePart, timePart, extra] = text.trim().split(/[ T]+/);
  if (extra !== undefined) return null;

  const day = parseDayText(datePart ?? '');
  if (!day) return null;
  if (timePart === undefined) return `${day}T00:00:00${APP_UTC_OFFSET}`;

  const time = TIME.exec(timePart);
  if (!time) return null;
  const hours = Number(time[1]);
  const minutes = Number(time[2]);
  const seconds = Number(time[3] ?? '0');
  if (hours > 23 || minutes > 59 || seconds > 59) return null;

  return `${day}T${pad(hours)}:${time[2]}:${pad(seconds)}${APP_UTC_OFFSET}`;
};
