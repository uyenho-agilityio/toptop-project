import type { ReorderMissingInput } from '@/utils';

// One item's reorder point, as the item detail shows it (T-69, spec m3-inventory Q-ROP-1
// to Q-ROP-4). `value` is the manual level when one is set, else the calculated point.
export type ReorderPointView = {
  skuId: string;
  windowDays: number;
  unitsSold: number;
  averagePerDay: number;
  leadTimeDays: number | null;
  safetyStock: number;
  calculated: number | null;
  manual: boolean;
  value: number | null;
  missing: ReorderMissingInput[];
};
