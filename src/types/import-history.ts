import type { ImportFileKind } from '@/constants';
import type { InventoryPaging } from './inventory';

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
};

export type ImportHistoryPage = {
  batches: ImportBatchView[];
  /** The footer figures: the page, the rows per page and the total (list-pagination rule). */
  paging: InventoryPaging;
};
