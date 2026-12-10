import type { LotInput } from '@/schemas';
import type { StockLotView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the lot API (T-67). The rules are checked on the server; this call only
// sends the lots and reads the lots that were saved.

export const splitStockIntoLots = (skuId: string, lots: LotInput[]) =>
  httpClient.post<StockLotView[]>(
    `/api/inventory-items/${encodeURIComponent(skuId)}/lots`,
    { lots },
  );
