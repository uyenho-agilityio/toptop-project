import type { CostSetting } from '@/schemas';
import { httpClient } from './httpClient';

// Client calls to the cost settings per platform (T-26). The rates are checked on the server;
// saving them is Admin only.

export const getCostSettings = () =>
  httpClient.get<CostSetting[]>('/api/cost-settings');

export const setCostSetting = (setting: CostSetting) =>
  httpClient.put<CostSetting>('/api/cost-settings', setting);
