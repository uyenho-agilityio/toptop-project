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

// The lots of an item with the balance each one holds, soonest expiry first (T-68). Reading is
// open to anyone with inventory access; the server writes off expired lots before it answers.
export const listLots = (skuId: string) =>
  httpClient.get<StockLotView[]>(
    `/api/inventory-items/${encodeURIComponent(skuId)}/lots`,
  );
