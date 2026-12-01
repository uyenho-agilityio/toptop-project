import type { CUSTOM_PERIOD, PERIODS } from '@/constants';
import type { DateRange } from './metrics';

export type Period = (typeof PERIODS)[number];

// The quick periods, or Custom when the range comes from the calendar (T-22).
export type PeriodMode = Period | typeof CUSTOM_PERIOD;

// A custom range being picked: the start, and the end once it is picked.
export type RangeDraft = { from: string | null; to: string | null };

// The selected range and the range right before it, of the same length.
export type PeriodRange = {
  current: DateRange;
  previous: DateRange;
  days: number;
};
