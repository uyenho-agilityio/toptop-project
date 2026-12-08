import { z } from 'zod';
import { IMPORT_MAX_BYTES } from '@/constants';

// The body of an orders import as the API receives it (spec m2-import-entry, Q-IMP-2).
// The text is the file's text (for an `.xlsx` file, the CSV text of its chosen sheet),
// already read in the browser; the server checks it again. `sheet` is the sheet of an
// `.xlsx` file, null for a CSV file. Keys the schema does not name are dropped.
export const importOrdersInputSchema = z.object({
  shopId: z.uuid(),
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().min(0).max(IMPORT_MAX_BYTES),
  sheet: z.string().trim().min(1).max(255).nullable().default(null),
  text: z.string().min(1).max(IMPORT_MAX_BYTES),
  // The Admin's confirmation of the shop, needed for a shop's first import (Q-IMP-9).
  confirmShop: z.boolean().optional(),
});

// What a caller sends: `sheet` may be left out, which means no sheet.
export type ImportOrdersBody = z.input<typeof importOrdersInputSchema>;
// The body after the schema: `sheet` is always there, null when none.
export type ImportOrdersParsed = z.output<typeof importOrdersInputSchema>;
