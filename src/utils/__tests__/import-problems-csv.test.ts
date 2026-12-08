import { describe, expect, it } from 'vitest';
import { problemsCsv } from '../import-problems-csv';

// The downloadable list of row problems (spec m2-import-entry, T-37). Cells are quoted,
// a formula in a cell is made text, and the file starts with a byte order mark so that
// Excel reads Vietnamese as UTF-8.

const BOM = '﻿';

describe('problemsCsv', () => {
  it('should write a header and one line per problem, in row order, with CRLF line ends', () => {
    const csv = problemsCsv([
      { row: 3, column: 'Order Status', message: 'Status not known' },
      { row: 14, column: 'Quantity', message: 'Must be above 0' },
    ]);

    expect(csv).toBe(
      `${BOM}"Row","Column","Problem"\r\n"3","Order Status","Status not known"\r\n"14","Quantity","Must be above 0"\r\n`,
    );
  });

  it('should double the quotes inside a cell and keep commas and line breaks inside it', () => {
    const csv = problemsCsv([
      { row: 2, column: 'Note', message: 'Say "no", then\nstop' },
    ]);

    expect(csv).toContain('"Say ""no"", then\nstop"');
  });

  it('should make a cell that starts like a formula into text', () => {
    const csv = problemsCsv([
      { row: 2, column: '=HYPERLINK("x")', message: '+1 or -2 or @cmd' },
    ]);

    expect(csv).toContain('"\'=HYPERLINK(""x"")"');
    expect(csv).toContain('"\'+1 or -2 or @cmd"');
  });

  it('should write only the header when there are no problems', () => {
    expect(problemsCsv([])).toBe(`${BOM}"Row","Column","Problem"\r\n`);
  });
});
