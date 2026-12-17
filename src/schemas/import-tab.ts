import { z } from 'zod';
import { IMPORT_TABS } from '@/constants';

// The open tab of the import page, read from the URL. A tab that is not known opens the
// file import, so a wrong link never shows an empty page.
export const importTabSearchSchema = z.object({
  tab: z.enum(IMPORT_TABS).catch('import'),
});

export type ImportTabSearch = z.infer<typeof importTabSearchSchema>;
