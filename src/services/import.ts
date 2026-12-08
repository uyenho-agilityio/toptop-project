import type { ImportOrdersBody } from '@/schemas';
import type { ImportPreview, ImportSaved } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the orders import API (T-37). The file's text goes as it is; the server
// checks the file and every row again. Admin only. A refusal rejects with an HttpError
// whose body lists the row problems (422).

// The preview: the counts and first rows of the import; nothing is saved.
export const previewOrders = (body: ImportOrdersBody) =>
  httpClient.post<ImportPreview>('/api/imports/preview', body);

// The import itself: saves the file as one batch.
export const importOrders = (body: ImportOrdersBody) =>
  httpClient.post<ImportSaved>('/api/imports', body);
