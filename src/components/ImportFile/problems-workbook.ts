import * as XLSX from 'xlsx';
import { formulaSafe, type ProblemLine } from '@/utils';

// The row problems as an `.xlsx` file, read by Excel with its columns wide enough to
// read (spec m2-import-entry, T-37). The rows and the formula protection are those of
// the CSV list.

const HEADER = ['Row', 'Column', 'Problem'];
const COLUMN_WIDTHS = [{ wch: 8 }, { wch: 24 }, { wch: 60 }];

export const problemsWorkbook = (
  problems: readonly ProblemLine[],
): ArrayBuffer => {
  const sheet = XLSX.utils.aoa_to_sheet([
    HEADER,
    ...problems.map(problem => [
      problem.row,
      formulaSafe(problem.column),
      formulaSafe(problem.message),
    ]),
  ]);
  sheet['!cols'] = COLUMN_WIDTHS;
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Problems');
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
};
