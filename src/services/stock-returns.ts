import type { ResolveReturnInput } from '@/schemas';
import type { PageRequest, WaitingReturnPage } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the returns awaiting receipt API (T-73). The rules are on the server;
// these calls only send the choice and read the answer.

export type StockReturnsPage = WaitingReturnPage;

// One page of the returns, asked by `page` and `pageSize` (list-pagination rule).
export const listStockReturns = (
  request: PageRequest = { page: 1, pageSize: 15 },
) =>
  httpClient.get<StockReturnsPage>(
    `/api/stock-returns?${new URLSearchParams({
      page: String(request.page),
      pageSize: String(request.pageSize),
    })}`,
  );

export const resolveStockReturn = (
  returnId: string,
  input: ResolveReturnInput,
) =>
  httpClient.post<{ id: string; state: string }>(
    `/api/stock-returns/${encodeURIComponent(returnId)}`,
    input,
  );
