import { z } from 'zod';
import { STOCK_QUANTITY_MAX } from '@/constants';

// Validation of one lot of a lot-tracked product (T-67, Q-TRK-2). The same rules run in
// the form and on the server. A lot code is optional: one is generated when it is empty.
const lotFields = z.object({
  lotCode: z.string().trim().max(40).optional(),
  expiresOn: z.iso.date(),
  manufacturedOn: z.iso.date().optional(),
});

const refuseLaterManufacturing = (
  lot: { manufacturedOn?: string; expiresOn: string },
  context: z.RefinementCtx,
) => {
  if (lot.manufacturedOn && lot.manufacturedOn > lot.expiresOn)
    context.addIssue({
      code: 'custom',
      path: ['manufacturedOn'],
      message: 'Manufacturing date must not be after the expiry date',
    });
};

// The details of a lot received with stock: its code, expiry and manufacturing date.
export const lotDetailsSchema = lotFields.superRefine(refuseLaterManufacturing);

// A lot of a split: its details and the quantity it holds.
export const lotInputSchema = lotFields
  .extend({
    quantity: z.number().int().positive().max(STOCK_QUANTITY_MAX),
  })
  .superRefine(refuseLaterManufacturing);

export type LotDetails = z.infer<typeof lotDetailsSchema>;
export type LotInput = z.input<typeof lotInputSchema>;
