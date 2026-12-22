import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { renderWithIntl } from '../__tests__/intl';
import { ImportTemplates } from '.';

// The template files on the import page (T-39, spec m3-catalog): each of the three
// templates downloads as CSV and as .xlsx, with the header row in the active language.

// Records what a download link saves: its file name and the blob behind it.
const savedFiles: { name: string; blob: Blob }[] = [];

afterEach(() => {
  cleanup();
  savedFiles.length = 0;
  vi.restoreAllMocks();
});

const captureDownloads = () => {
  const createObjectURL = vi.fn((blob: Blob) => {
    savedFiles.push({ name: '', blob });
    return 'blob:template';
  });
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const last = savedFiles[savedFiles.length - 1];
    if (last) last.name = this.download;
  });
};

// The text of a saved CSV, keeping its byte order mark (Blob.text would drop it).
const csvText = (blob: Blob) =>
  blob
    .arrayBuffer()
    .then(bytes => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes));

// The buttons of one template, in the order of the page: the three templates are
// products and items, opening stock, then purchase records.
const downloadButton = (template: number, format: 'CSV' | 'Excel') => {
  const label = `Download ${format}`;
  return screen.getAllByRole('button', { name: label })[template];
};

describe('ImportTemplates', () => {
  it('should offer each template as a CSV and an Excel download', () => {
    renderWithIntl(<ImportTemplates />);

    expect(
      screen.getByRole('heading', { name: 'Products and inventory items' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Opening stock' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Purchase records' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Download CSV' }),
    ).toHaveLength(4);
    expect(
      screen.getAllByRole('button', { name: 'Download Excel' }),
    ).toHaveLength(4);
  });

  it('should save the products template as CSV with the English header row', async () => {
    const user = userEvent.setup();
    captureDownloads();
    renderWithIntl(<ImportTemplates />);

    await user.click(downloadButton(0, 'CSV'));

    const [file] = savedFiles;
    expect(file.name).toBe('toptop-inventory-items-template.csv');
    expect(file.blob.type).toBe('text/csv;charset=utf-8');
    expect(await csvText(file.blob)).toBe(
      '﻿Name,Unit,Category,SKU code,Selling price,Status\r\n',
    );
  });

  it('should save the purchase template as an Excel file with a Template and a Guide sheet', async () => {
    const user = userEvent.setup();
    captureDownloads();
    renderWithIntl(<ImportTemplates />);

    await user.click(downloadButton(2, 'Excel'));

    const [file] = savedFiles;
    expect(file.name).toBe('toptop-purchase-records-template.xlsx');
    const book = XLSX.read(new Uint8Array(await file.blob.arrayBuffer()), {
      type: 'array',
    });
    expect(book.SheetNames).toEqual(['Template', 'Guide']);
    expect(
      XLSX.utils.sheet_to_json<string[]>(book.Sheets.Template, {
        header: 1,
      })[0],
    ).toEqual([
      'Record reference',
      'Supplier',
      'Purchase date',
      'Due date',
      'SKU code',
      'Quantity',
      'Purchase unit',
      'Unit price',
    ]);
  });

  it('should write the header row in Vietnamese when the page is in Vietnamese', async () => {
    const user = userEvent.setup();
    captureDownloads();
    renderWithIntl(<ImportTemplates />, 'vi');

    await user.click(screen.getAllByRole('button', { name: 'Tải CSV' })[1]);

    expect(await csvText(savedFiles[0].blob)).toBe(
      '﻿Mã SKU,Số lượng,Giá vốn mỗi đơn vị\r\n',
    );
  });
});
