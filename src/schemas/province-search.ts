import { z } from 'zod';
import { PROVINCE_PAYMENT_FILTERS } from '@/constants';

// The URL params of the province page (T-140). The period comes from the shared period
// params; this schema reads the payment filter (spec Q-OUT-6).
export const provinceSearchSchema = z.object({
  payment: z.enum(PROVINCE_PAYMENT_FILTERS).catch(PROVINCE_PAYMENT_FILTERS[0]),
});

export type ProvinceSearch = z.output<typeof provinceSearchSchema>;
