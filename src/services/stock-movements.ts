import type { StockMovementReason } from '@/constants';
import type { ManualMovementInput } from '@/schemas';
import type { StockMovementView } from '@/types';
import type { DisplayedStock } from '@/utils';
import { httpClient } from './httpClient';

// Client calls to the stock movement API (T-72). The figure and the rules are worked out
// on the server; these calls only send the input and read the answer.

export type StockHistoryPage = DisplayedStock & {
  movements: StockMovementView[];
};

export const listStockMovements = (skuId: string) =>
  httpClient.get<StockHistoryPage>(
    `/api/stock-movements?skuId=${encodeURIComponent(skuId)}`,
  );

export const postStockMovement = (input: ManualMovementInput) =>
  httpClient.post<StockMovementView>('/api/stock-movements', input);

export const reverseStockMovement = (
  movementId: string,
  reason: { reasonCode: StockMovementReason; note?: string },
) =>
  httpClient.post<StockMovementView>(
    `/api/stock-movements/${encodeURIComponent(movementId)}/reverse`,
    reason,
  );
