import type { ImportOrdersBody } from '@/schemas';
import type { ImportSaved } from '@/types';
import { httpClient } from './httpClient';

// Client call to the orders import API (T-37). The file's text goes as it is; the server
// checks the file and every row again. Admin only. A refusal rejects with an HttpError
// whose body lists the row problems (422).
export const importOrders = (body: ImportOrdersBody) =>
  httpClient.post<ImportSaved>('/api/imports', body);
