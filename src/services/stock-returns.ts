import type { ResolveReturnInput } from '@/schemas';
import type { WaitingReturn } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the returns awaiting receipt API (T-73). The rules are on the server;
// these calls only send the choice and read the answer.

export type StockReturnsPage = { returns: WaitingReturn[] };

export const listStockReturns = () =>
  httpClient.get<StockReturnsPage>('/api/stock-returns');

export const resolveStockReturn = (
  returnId: string,
  input: ResolveReturnInput,
) =>
  httpClient.post<{ id: string; state: string }>(
    `/api/stock-returns/${encodeURIComponent(returnId)}`,
    input,
  );
