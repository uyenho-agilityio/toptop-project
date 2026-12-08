// The downloadable list of row problems (spec m2-import-entry, T-37). Every cell is
// quoted with its quotes doubled, a cell that starts like a formula is made text with a
// leading apostrophe, and the file starts with a byte order mark so Excel reads UTF-8.

export type ProblemLine = { row: number; column: string; message: string };

const BOM = '﻿';
const FORMULA_START = /^[=+\-@\t\r]/;

// A text cell that starts like a formula gets a leading apostrophe, in CSV and in Excel.
export const formulaSafe = (value: string) =>
  FORMULA_START.test(value) ? `'${value}` : value;

const cell = (value: string) => `"${formulaSafe(value).replace(/"/g, '""')}"`;

export const problemsCsv = (problems: readonly ProblemLine[]): string => {
  const lines = [
    ['Row', 'Column', 'Problem'].map(cell).join(','),
    ...problems.map(problem =>
      [String(problem.row), problem.column, problem.message]
        .map(cell)
        .join(','),
    ),
  ];
  return `${BOM}${lines.join('\r\n')}\r\n`;
};
