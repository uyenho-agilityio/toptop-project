export type WaitingReturn = {
  id: string;
  skuId: string;
  skuCode: string;
  platformOrderId: string;
  quantity: number;
  createdAt: string;
  /** More than RETURN_WAIT_DAYS days since the return was recorded (P-STK-2). */
  isLongWait: boolean;
};
