import { z } from 'zod';
import { STOCK_QUANTITY_MAX } from '@/constants';

// Validation of one lot of a lot-tracked product (T-67, Q-TRK-2). The same rules run in
// the form and on the server. A lot code is optional: one is generated when it is empty.
export const lotInputSchema = z
  .object({
    lotCode: z.string().trim().max(40).optional(),
    expiresOn: z.iso.date(),
    manufacturedOn: z.iso.date().optional(),
    quantity: z.number().int().positive().max(STOCK_QUANTITY_MAX),
  })
  .superRefine((lot, context) => {
    if (lot.manufacturedOn && lot.manufacturedOn > lot.expiresOn)
      context.addIssue({
        code: 'custom',
        path: ['manufacturedOn'],
        message: 'Manufacturing date must not be after the expiry date',
      });
  });

export type LotInput = z.input<typeof lotInputSchema>;
