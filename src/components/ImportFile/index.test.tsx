import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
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
      screen.getByText('orders.csv is ready. The next step checks every row.'),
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
