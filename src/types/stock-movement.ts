import type { StockMovementType } from '@/constants';

// A posted stock movement as the screen and the API read it (T-72). `quantity` is signed,
// in stock units.
export type StockMovementView = {
  id: string;
  skuId: string;
  movementType: StockMovementType;
  quantity: number;
  reasonCode: string | null;
  note: string | null;
  effectiveDate: string;
  reversesMovementId: string | null;
  createdBy: string;
  createdAt: string;
};
