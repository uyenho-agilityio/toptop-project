import { BUYER_DROPPED_COLUMNS } from '@/constants';

// The values of a row that may be stored: every column except the buyer columns that
// are dropped on import (spec Q-IMP-10). Used before a row is written, so the dropped
// values never reach a column or `raw`.
const DROPPED = new Set<string>(BUYER_DROPPED_COLUMNS);

export const storedValuesOf = (
  values: Record<string, string>,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).filter(([column]) => !DROPPED.has(column)),
  );
