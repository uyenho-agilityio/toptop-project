import { z } from 'zod';
import { IMPORT_MAX_BYTES } from '@/constants';

// The body of an orders import as the API receives it (spec m2-import-entry, Q-IMP-2).
// The text is the file's text, already decoded in the browser; the server checks the
// file again. Keys the schema does not name are dropped.
export const importOrdersInputSchema = z.object({
  shopId: z.uuid(),
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().min(0).max(IMPORT_MAX_BYTES),
  text: z.string().min(1).max(IMPORT_MAX_BYTES),
});

export type ImportOrdersBody = z.output<typeof importOrdersInputSchema>;
