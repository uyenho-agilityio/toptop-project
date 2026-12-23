import type { UnitCostEstimateView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the estimated unit cost of one inventory item (T-157). Changing it is
// Admin only, and the server checks the figure again.

export const getUnitCostEstimate = (skuId: string) =>
  httpClient.get<UnitCostEstimateView | null>(
    `/api/inventory-items/${skuId}/estimate`,
  );

export const createUnitCostEstimate = (skuId: string, unitCost: number) =>
  httpClient.post<UnitCostEstimateView | null>(
    `/api/inventory-items/${skuId}/estimate`,
    { unitCost },
  );

export const setUnitCostEstimate = (skuId: string, unitCost: number) =>
  httpClient.put<UnitCostEstimateView | null>(
    `/api/inventory-items/${skuId}/estimate`,
    { unitCost },
  );
