import type { PERIODS } from '@/constants';
import type { DateRange } from './metrics';

export type Period = (typeof PERIODS)[number];

// The selected range and the range right before it, of the same length.
export type PeriodRange = {
  current: DateRange;
  previous: DateRange;
  days: number;
};
