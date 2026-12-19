import { z } from 'zod';
import { COST_METHODS } from '@/constants';

// The Business cost-method setting (spec m4-profit-engine, Q-PRF-4).
export const costMethodSchema = z.object({
  method: z.enum(COST_METHODS),
});

export type CostMethodSetting = z.infer<typeof costMethodSchema>;
