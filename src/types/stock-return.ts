import type { InventoryPaging } from './inventory';

// One page of the returns waiting for receipt (list-pagination rule).
export type WaitingReturnPage = {
  returns: WaitingReturn[];
  paging: InventoryPaging;
};

export type WaitingReturn = {
  id: string;
  skuId: string;
  skuCode: string;
  platformOrderId: string;
  quantity: number;
  createdAt: string;
  /** More than RETURN_WAIT_DAYS days since the return was recorded (P-STK-2). */
  isLongWait: boolean;
  /** A serial-tracked item: the Admin enters the exact serials of the returned units (T-136). */
  isSerial: boolean;
};
