import type {
  createInventoryItemInputSchema,
  updateInventoryItemInputSchema,
} from '@/schemas';
import type { z } from 'zod';
import type { InventoryItemView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the inventory item API (T-64). The API answers Admin only for
// writes; the list itself is read on the server with the page.
export const createInventoryItem = (
  input: z.input<typeof createInventoryItemInputSchema>,
) => httpClient.post<InventoryItemView>('/api/inventory-items', input);

export const updateInventoryItem = (
  itemId: string,
  input: z.input<typeof updateInventoryItemInputSchema>,
) =>
  httpClient.patch<InventoryItemView>(
    `/api/inventory-items/${encodeURIComponent(itemId)}`,
    input,
  );
