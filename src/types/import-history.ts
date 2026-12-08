import type { ImportFileKind } from '@/constants';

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
  /** 1-based. */
  page: number;
  hasNext: boolean;
};
