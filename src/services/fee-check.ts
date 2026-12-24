import type { FeeCheckPage } from '@/types';
import type { FeeCheckSearch } from '@/schemas';
import { httpClient } from './httpClient';

// Client call of the fee check (T-144). The server checks the finance grant and the Admin role.
export const getFeeCheck = (
  query: Pick<FeeCheckSearch, 'from' | 'to'> & { page?: number },
) =>
  httpClient.get<FeeCheckPage>(
    `/api/fee-check?from=${query.from}&to=${query.to}&page=${query.page ?? 1}`,
  );
