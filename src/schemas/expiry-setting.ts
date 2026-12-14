import { z } from 'zod';
import { DEFAULT_WARN_DAYS, WARN_DAYS_MAX, WARN_DAYS_MIN } from '@/constants';

// The expiry warning window the Admin sets (T-68, Q-TRK-3): whole days, 1 to 365.
export const expirySettingSchema = z.object({
  warnDays: z.number().int().min(WARN_DAYS_MIN).max(WARN_DAYS_MAX),
});

export type ExpirySetting = z.infer<typeof expirySettingSchema>;

export const defaultExpirySetting: ExpirySetting = {
  warnDays: DEFAULT_WARN_DAYS,
};
