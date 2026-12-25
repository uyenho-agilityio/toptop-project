import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { renderWithIntl } from '../__tests__/intl';
import { ImportFile } from '.';
import { IMPORT_MAX_BYTES, TIKTOK_ORDERS_FORMAT } from '@/constants';
import type { ShopView } from '@/types';

const activeShop: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
  connection: null,
  choices: [],
};

const inactiveShop: ShopView = {
  ...activeShop,
  id: 'shop-2',
  name: 'Hoa Mai Shopee',
  platform: 'shopee',
  status: 'inactive',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderPage = (shops: ShopView[] = [activeShop, inactiveShop]) =>
  renderWithIntl(<ImportFile shops={shops} />);

const fileInput = () => screen.getByLabelText('Report file');

// Opens a select by its label and picks the option with the given name.
const chooseOption = async (
  user: ReturnType<typeof userEvent.setup>,
  field: string,
  option: string,
) => {
  await user.click(screen.getByLabelText(field));
  await user.click(screen.getByRole('option', { name: option }));
};

// A synthetic file: the name and size are what the checks read.
const fakeFile = (name: string, size = 1024) => {
  const file = new File(['Order ID,Status\n'], name, { type: 'text/csv' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

describe('ImportFile: choosing the shop', () => {
  it('should offer only the active shops', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByLabelText('Shop'));
    const options = screen.getAllByRole('option').map(o => o.textContent);
    expect(options).toContain('Hoa Mai TikTok (TikTok Shop)');
    expect(options.join(' ')).not.toContain('Hoa Mai Shopee');
  });

  it('should keep the file input off until a shop is chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(fileInput()).toBeDisabled();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');
    expect(fileInput()).toBeEnabled();
  });

  it('should explain that a shop is needed when there is no active shop', () => {
    renderPage([inactiveShop]);

    expect(
      screen.getByText('Add an active shop first. A file goes to a shop.'),
    ).toBeInTheDocument();
    expect(fileInput()).toBeDisabled();
  });
});

describe('ImportFile: choosing the file', () => {
  it('should accept a csv file under the limit and show its name', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(fileInput(), fakeFile('orders.csv'));

    expect(
      screen.getByText('orders.csv is ready to import.'),
    ).toBeInTheDocument();
  });

  it('should refuse an .xls file and ask for a CSV or Excel file', async () => {
    // The picker filters by `accept`; this test checks the file-level rule itself.
    const user = userEvent.setup({ applyAccept: false });
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(fileInput(), fakeFile('old.xls'));

    expect(
      screen.getByText(
        'This file type is not supported. Use a CSV (.csv) or Excel (.xlsx) file.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/is ready/)).not.toBeInTheDocument();
  });

  it('should refuse a file over the size limit', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(
      fileInput(),
      fakeFile('orders.csv', IMPORT_MAX_BYTES + 1),
    );

    expect(
      screen.getByText(
        'The file is larger than 10 MB. Download a shorter period from Seller Center.',
      ),
    ).toBeInTheDocument();
  });
});

// A file from raw bytes: the text is read as bytes, so the encoding is the test's.
const bytesFile = (name: string, bytes: number[]) =>
  new File([new Uint8Array(bytes)], name, { type: 'text/csv' });

const ordersHeader = TIKTOK_ORDERS_FORMAT.columns.map(c => c.name).join(',');

describe('ImportFile: checking the text of a csv file', () => {
  it('should refuse a Windows-1258 file, ask to save it as CSV UTF-8, and send nothing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    // "Mã đơn,S" in Windows-1258.
    await user.upload(
      fileInput(),
      bytesFile('orders.csv', [0x4d, 0xe3, 0x20, 0xf0, 0x6f, 0x6e, 0x2c, 0x53]),
    );

    expect(
      screen.getByText(
        'The file is not UTF-8. In Excel, save it as CSV UTF-8, or download the file again from Seller Center, then upload it again.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/is ready/)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should name the header line and the expected line when a stray line sits above the header', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    const text = `Report generated 2026-12-17\n${ordersHeader}\n`;
    await user.upload(
      fileInput(),
      new File([text], 'orders.csv', { type: 'text/csv' }),
    );

    expect(
      screen.getByText(
        'The column header is on line 2, not line 1. Delete the lines above it, or download the file again from Seller Center.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/is ready/)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should accept a UTF-8 file with a byte order mark and send its text without the mark', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      Response.json(
        {
          counts: {
            total: 0,
            new: 0,
            updated: 0,
            unchanged: 0,
            notInFile: 0,
          },
          rows: [],
        },
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    const mark = [0xef, 0xbb, 0xbf];
    const body = [...new TextEncoder().encode(`Order ID,Status\n`)];
    await user.upload(fileInput(), bytesFile('orders.csv', [...mark, ...body]));
    expect(
      screen.getByText('orders.csv is ready to import.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preview' }));

    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.text).toBe('Order ID,Status\n');
  });
});

describe('ImportFile: previewing and importing the file', () => {
  const previewButton = () => screen.getByRole('button', { name: 'Preview' });
  const confirmButton = () => screen.getByRole('button', { name: 'Confirm' });

  const pickFile = async (user: ReturnType<typeof userEvent.setup>) => {
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');
    await user.upload(fileInput(), fakeFile('orders.csv'));
  };

  const preview = {
    counts: { total: 3, new: 2, updated: 1, unchanged: 0, notInFile: 1 },
    rows: [
      {
        row: 3,
        platformOrderId: 'FAKE-1001',
        sku: '9000000001',
        change: 'new',
        before: null,
        after: {
          header: { status: 'shipping', orderTime: '2026-12-01T02:00:00.000Z' },
          fields: {
            productName: 'Fake product A',
            quantity: 2,
            unitPrice: 100000,
            discount: 0,
          },
        },
      },
    ],
  };

  it('should say how many orders are unclassified after a save', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(preview, { status: 200 }))
        .mockResolvedValueOnce(
          Response.json(
            {
              batchId: 'batch-1',
              counts: {
                total: 3,
                new: 2,
                updated: 1,
                unchanged: 0,
                notInFile: 1,
              },
              unclassifiedOrders: 2,
            },
            { status: 201 },
          ),
        ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'This import saves 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
    );
    await user.click(confirmButton());

    expect(
      await screen.findByText(
        'Imported 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file. 2 orders could not be classified and are shown as unclassified.',
      ),
    ).toBeInTheDocument();
  });

  it('should keep the preview open with a loading state until the import finishes', async () => {
    let finish: (response: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(preview, { status: 200 }))
        .mockReturnValueOnce(
          new Promise<Response>(resolve => {
            finish = resolve;
          }),
        ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'This import saves 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
    );
    await user.click(confirmButton());

    expect(
      screen.getAllByRole('status', { name: 'Importing…' }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole('dialog', { name: 'Check before importing' }),
    ).toBeInTheDocument();

    finish(
      Response.json(
        {
          batchId: 'batch-1',
          counts: { total: 3, new: 2, updated: 1, unchanged: 0, notInFile: 1 },
        },
        { status: 201 },
      ),
    );
    expect(
      await screen.findByText(
        'Imported 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
      ),
    ).toBeInTheDocument();
  });

  it('should show the period the file covers in the preview, before the save', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { ...preview, period: { start: '2026-12-01', end: '2026-12-31' } },
            { status: 200 },
          ),
        ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());

    expect(
      await screen.findByText('01/12/2026 – 31/12/2026'),
    ).toBeInTheDocument();
  });

  it('should show the preview first, and save only after the user confirms', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(preview, { status: 200 }))
      .mockResolvedValueOnce(
        Response.json(
          {
            batchId: 'batch-1',
            counts: {
              total: 3,
              new: 2,
              updated: 1,
              unchanged: 0,
              notInFile: 1,
            },
          },
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'This import saves 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Order' }),
    ).toBeInTheDocument();
    const line = screen.getByRole('row', { name: /FAKE-1001/ });
    expect(within(line).getByText('3')).toBeInTheDocument();
    expect(within(line).getByText('9000000001')).toBeInTheDocument();
    expect(within(line).getByText('New')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/imports/preview');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(confirmButton());

    expect(
      await screen.findByText(
        'Imported 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
      ),
    ).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/imports');
    expect(JSON.parse(init.body)).toMatchObject({
      shopId: 'shop-1',
      fileName: 'orders.csv',
      text: 'Order ID,Status\n',
    });
  });

  it('should ask the Admin to confirm the shop before its first import, and send the confirmation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ ...preview, firstImport: true }, { status: 200 }),
      )
      .mockResolvedValueOnce(
        Response.json(
          {
            batchId: 'batch-1',
            counts: {
              total: 3,
              new: 2,
              updated: 1,
              unchanged: 0,
              notInFile: 1,
            },
          },
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'This import saves 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
    );

    expect(confirmButton()).toBeDisabled();
    await user.click(
      screen.getByRole('checkbox', { name: /first import of Hoa Mai TikTok/ }),
    );
    expect(confirmButton()).toBeEnabled();
    await user.click(confirmButton());

    await screen.findByText(
      'Imported 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
    );
    const [, init] = fetchMock.mock.calls[1];
    expect(JSON.parse(init.body)).toMatchObject({ confirmShop: true });
  });

  it('should not say how many lines are shown when the preview lists no lines', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json(
          {
            counts: {
              total: 2,
              new: 2,
              updated: 0,
              unchanged: 0,
              notInFile: 0,
            },
            rows: [],
          },
          { status: 200 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'This import saves 2 lines: 2 new, 0 updated, 0 unchanged, 0 not in this file.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Showing the first 0/)).not.toBeInTheDocument();
  });

  it('should show no table when the preview lists no lines', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json(
          {
            counts: {
              total: 79,
              new: 79,
              updated: 0,
              unchanged: 0,
              notInFile: 0,
            },
            rows: [],
          },
          { status: 200 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'This import saves 79 lines: 79 new, 0 updated, 0 unchanged, 0 not in this file.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('should save nothing when the user cancels the preview', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json(preview, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'This import saves 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.queryByRole('button', { name: 'Confirm' }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should list each row the server refuses, with its column and reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: 'The file has rows that cannot be imported',
            problems: [
              { row: 3, column: 'Order Status', reason: 'invalidStatus' },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'Row 3, column Order Status: This status is not known yet.',
      ),
    ).toBeInTheDocument();
  });

  it('should list the first 20 problems and say how many there are in all', async () => {
    const problems = Array.from({ length: 25 }, (_, index) => ({
      row: index + 3,
      column: 'Order Status',
      reason: 'invalidStatus',
    }));
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: 'The file has rows that cannot be imported', problems },
            { status: 422 },
          ),
        ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'Showing the first 20 of 25 problems. Download the list to see all.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Row \d+, column/)).toHaveLength(20);
  });

  it('should show the stored and the new value of each changed value of an updated row', async () => {
    const values = {
      header: { status: 'shipping', orderTime: '2026-12-01T02:00:00.000Z' },
      fields: {
        productName: 'Fake product A',
        quantity: 2,
        unitPrice: 100000,
        discount: 0,
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            counts: {
              total: 1,
              new: 0,
              updated: 1,
              unchanged: 0,
              notInFile: 0,
            },
            rows: [
              {
                row: 3,
                platformOrderId: 'FAKE-1001',
                sku: '9000000001',
                change: 'updated',
                before: values,
                after: { ...values, fields: { ...values.fields, quantity: 5 } },
              },
            ],
          },
          { status: 200 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(await screen.findByText('Quantity: 2 → 5')).toBeInTheDocument();
  });

  it('should say nothing was saved when the server refuses without row problems', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ error: 'This shop is inactive' }, { status: 422 }),
        ),
    );
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(previewButton());

    expect(
      await screen.findByText(
        'The file was not imported. Nothing was saved; fix the file or try again.',
      ),
    ).toBeInTheDocument();
  });

  it('should download the row problems as a CSV file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: 'The file has rows that cannot be imported',
            problems: [
              { row: 3, column: 'Order Status', reason: 'invalidStatus' },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    const createObjectURL = vi.fn<(blob: Blob) => string>(
      () => 'blob:problems',
    );
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'Row 3, column Order Status: This status is not known yet.',
    );

    await user.click(
      screen.getByRole('button', { name: 'Download problems (CSV)' }),
    );

    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('should download the row problems as an Excel file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            error: 'The file has rows that cannot be imported',
            problems: [
              { row: 3, column: 'Order Status', reason: 'invalidStatus' },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    const createObjectURL = vi.fn<(blob: Blob) => string>(
      () => 'blob:problems',
    );
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);
    await user.click(previewButton());
    await screen.findByText(
      'Row 3, column Order Status: This status is not known yet.',
    );

    await user.click(
      screen.getByRole('button', { name: 'Download problems (Excel)' }),
    );

    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});

// A workbook file with the given sheets, each a list of rows, built with SheetJS.
const workbookFile = (name: string, sheets: Record<string, string[][]>) => {
  const book = XLSX.utils.book_new();
  for (const [sheetName, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(
      book,
      XLSX.utils.aoa_to_sheet(rows),
      sheetName,
    );
  }
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  return new File([bytes], name);
};

describe('ImportFile: choosing an Excel file', () => {
  it('should be ready at once for a workbook with one sheet', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(
      fileInput(),
      workbookFile('orders.xlsx', { Orders: [['Order ID', 'Status']] }),
    );

    expect(
      await screen.findByText('orders.xlsx is ready to import.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Sheet')).not.toBeInTheDocument();
  });

  it('should wait for the sheet when the workbook has several', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(
      fileInput(),
      workbookFile('orders.xlsx', {
        Orders: [['Order ID', 'Status']],
        Lines: [['Order ID', 'Status']],
      }),
    );

    expect(await screen.findByLabelText('Sheet')).toBeInTheDocument();
    expect(screen.queryByText(/is ready to import/)).not.toBeInTheDocument();

    await chooseOption(user, 'Sheet', 'Lines');

    expect(
      await screen.findByText('orders.xlsx is ready to import.'),
    ).toBeInTheDocument();
  });

  it('should refuse a file that is not a readable workbook', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseOption(user, 'Shop', 'Hoa Mai TikTok (TikTok Shop)');

    await user.upload(
      fileInput(),
      // A zip signature followed by junk: an .xlsx file that cannot be opened.
      new File(
        [new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01])],
        'broken.xlsx',
      ),
    );

    expect(
      await screen.findByText(
        'The Excel file cannot be read. Save it again as .xlsx and upload it again.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/is ready to import/)).not.toBeInTheDocument();
  });
});
