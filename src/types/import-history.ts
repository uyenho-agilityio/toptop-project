import type { ImportFileKind } from '@/constants';
import type { InventoryPaging } from './inventory';
import type { ImportPeriod } from './import';

// One completed import as the history shows it (T-38, spec m2-import-entry).
export type ImportBatchView = {
  id: string;
  /** ISO time the import was completed. */
  createdAt: string;
  fileKind: ImportFileKind;
  shopName: string;
  fileName: string;
  totalRows: number;
  newRows: number;
  updatedRows: number;
  unchangedRows: number;
  importedByName: string;
  importedByEmail: string;
  /** The first and last day the file covers (T-148); null for products and older batches. */
  period: ImportPeriod | null;
};

export type ImportHistoryPage = {
  batches: ImportBatchView[];
  /** The footer figures: the page, the rows per page and the total (list-pagination rule). */
  paging: InventoryPaging;
};
