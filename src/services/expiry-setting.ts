import type { ExpirySetting } from '@/schemas';
import { httpClient } from './httpClient';

// Client calls to the expiry warning window (T-68). The window is checked on the server; saving
// it is Admin only.

export const getExpirySetting = () =>
  httpClient.get<ExpirySetting>('/api/expiry-setting');

export const setExpirySetting = (warnDays: number) =>
  httpClient.put<ExpirySetting>('/api/expiry-setting', { warnDays });

// How many items have a lot expiring within the window, and the window (T-68, Q-TRK-3).
export const getExpirySummary = () =>
  httpClient.get<{ expiringItems: number; warnDays: number }>(
    '/api/expiry-setting/summary',
  );
