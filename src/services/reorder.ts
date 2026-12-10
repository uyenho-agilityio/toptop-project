import type { ReorderPointView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the reorder point API (T-69). The figure and the window are worked out
// on the server; saving the window is Admin only.

export const getReorderPoint = (itemId: string) =>
  httpClient.get<ReorderPointView>(
    `/api/reorder-point/${encodeURIComponent(itemId)}`,
  );

export const getReorderWindow = async (): Promise<number> => {
  const { windowDays } = await httpClient.get<{ windowDays: number }>(
    '/api/reorder-point/window',
  );
  return windowDays;
};

export const setReorderWindow = async (windowDays: number): Promise<number> => {
  const saved = await httpClient.put<{ windowDays: number }>(
    '/api/reorder-point/window',
    { windowDays },
  );
  return saved.windowDays;
};
