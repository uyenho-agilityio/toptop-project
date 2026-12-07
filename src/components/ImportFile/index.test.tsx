import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ImportFile } from '.';
import { IMPORT_MAX_BYTES } from '@/constants';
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

// A synthetic file: the name and size are what the checks read.
const fakeFile = (name: string, size = 1024) => {
  const file = new File(['Order ID,Status\n'], name, { type: 'text/csv' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

describe('ImportFile: choosing the shop', () => {
  it('should offer only the active shops', () => {
    renderPage();

    const shopSelect = screen.getByLabelText('Shop');
    expect(shopSelect).toHaveTextContent('Hoa Mai TikTok');
    expect(shopSelect).not.toHaveTextContent('Hoa Mai Shopee');
  });

  it('should keep the file input off until a shop is chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(fileInput()).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Shop'), 'shop-1');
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
    await user.selectOptions(screen.getByLabelText('Shop'), 'shop-1');

    await user.upload(fileInput(), fakeFile('orders.csv'));

    expect(
      screen.getByText('orders.csv is ready to import.'),
    ).toBeInTheDocument();
  });

  it('should refuse an .xls file and say which types are accepted', async () => {
    // The picker filters by `accept`; this test checks the file-level rule itself.
    const user = userEvent.setup({ applyAccept: false });
    renderPage();
    await user.selectOptions(screen.getByLabelText('Shop'), 'shop-1');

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
    await user.selectOptions(screen.getByLabelText('Shop'), 'shop-1');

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

describe('ImportFile: importing the file', () => {
  const importButton = () =>
    screen.getByRole('button', { name: 'Import file' });

  const pickFile = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.selectOptions(screen.getByLabelText('Shop'), 'shop-1');
    await user.upload(fileInput(), fakeFile('orders.csv'));
  };

  it('should send the file text to the import API and show the counts it saved', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        {
          batchId: 'batch-1',
          counts: { total: 3, new: 2, updated: 1, unchanged: 0, notInFile: 1 },
        },
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderPage();
    await pickFile(user);

    await user.click(importButton());

    expect(
      await screen.findByText(
        'Imported 3 lines: 2 new, 1 updated, 0 unchanged, 1 not in this file.',
      ),
    ).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/imports');
    expect(JSON.parse(init.body)).toMatchObject({
      shopId: 'shop-1',
      fileName: 'orders.csv',
      text: 'Order ID,Status\n',
    });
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

    await user.click(importButton());

    expect(
      await screen.findByText(
        'Row 3, column Order Status: This status is not known yet.',
      ),
    ).toBeInTheDocument();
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

    await user.click(importButton());

    expect(
      await screen.findByText(
        'The file was not imported. Nothing was saved; fix the file or try again.',
      ),
    ).toBeInTheDocument();
  });
});
