import type { InventoryPaging } from './inventory';

// The fee check tolerances (T-144, Q-THR-1): a fraction of the order value, and whole VND.
export type FeeThresholds = {
  tolerancePoints: number;
  toleranceVnd: number;
};

export type FeeCheckRow = {
  platformOrderId: string;
  platform: string;
  check: 'fee' | 'shipping';
  expected: number;
  actual: number;
  difference: number;
  topLine: string;
  /** The charged package weight in kg; null when the file has none (fee rows and blank cells). */
  weightKg: number | null;
};

export type FeeCheckPage = {
  from: string;
  to: string;
  rows: FeeCheckRow[];
  total: number;
  /** Settled orders not checked because no fee rate is configured. */
  unavailable: number;
  paging: InventoryPaging;
};
