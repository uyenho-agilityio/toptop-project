import { z } from 'zod';
import { SERIAL_MAX_LENGTH, SERIAL_RANGE_MAX } from '@/constants';

// Validation of the serial screens and API (T-136, spec m3-inventory Q-TRK-5). The same rules
// run in the form and on the server.

const serialText = z.string().trim().min(1).max(SERIAL_MAX_LENGTH);

// Packing: the serials of one item to link to an order line.
export const assignSerialsInputSchema = z.strictObject({
  skuId: z.uuid(),
  serials: z.array(serialText).min(1).max(SERIAL_RANGE_MAX),
});

// The lookup box: one serial.
export const lookupSerialQuerySchema = z.strictObject({
  serial: serialText,
});

export type AssignSerialsInput = z.infer<typeof assignSerialsInputSchema>;
export type LookupSerialQuery = z.infer<typeof lookupSerialQuerySchema>;
