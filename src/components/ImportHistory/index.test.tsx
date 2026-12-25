import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ImportHistory } from '.';
import type {
  ImportBatchView,
  ImportHistoryPage,
  InventoryPaging,
} from '@/types';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('tab=history&page=1'),
}));

vi.mock('@/i18n', async () => {
  const React = await import('react');
  return {
    Link: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children: React.ReactNode;
    }) => React.createElement('a', { href, ...rest }, children),
    useRouter: () => ({ push: vi.fn() }),
    usePathname: () => '/settings/import',
  };
});

afterEach(cleanup);

const ordersImport: ImportBatchView = {
  id: 'batch-1',
  createdAt: '2026-12-03T03:00:00.000Z',
  fileKind: 'tiktok_shop_orders',
  shopName: 'A TikTok',
  fileName: 'orders-fake.csv',
  totalRows: 3,
  newRows: 2,
  updatedRows: 1,
  unchangedRows: 0,
  importedByName: 'Lan Nguyen',
  importedByEmail: 'lan@example.com',
  period: null,
};

const onePage: InventoryPaging = {
  page: 1,
  pageSize: 15,
  pageCount: 1,
  total: 1,
  from: 1,
  to: 1,
};

const page = (
  overrides: Partial<ImportHistoryPage> = {},
): ImportHistoryPage => ({
  batches: [ordersImport],
  paging: onePage,
  ...overrides,
});

describe('ImportHistory', () => {
  it('should show the data type, shop, file, counts and who imported each file', () => {
    renderWithIntl(<ImportHistory page={page()} />);

    expect(screen.getAllByText('TikTok Shop orders').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A TikTok').length).toBeGreaterThan(0);
    expect(screen.getAllByText('orders-fake.csv').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('3 rows: 2 new, 1 updated, 0 unchanged').length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Lan Nguyen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('lan@example.com').length).toBeGreaterThan(0);
  });

  it('should show the period each file covers as dd/mm/yyyy', () => {
    renderWithIntl(
      <ImportHistory
        page={page({
          batches: [
            {
              ...ordersImport,
              period: { start: '2026-12-01', end: '2026-12-31' },
            },
          ],
        })}
      />,
    );

    expect(
      screen.getAllByText('01/12/2026 – 31/12/2026').length,
    ).toBeGreaterThan(0);
  });

  it('should show a dash for a file with no period', () => {
    renderWithIntl(<ImportHistory page={page()} />);

    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('should show the time of each import', () => {
    renderWithIntl(<ImportHistory page={page()} />);

    expect(screen.getAllByText(/Dec 3, 2026/).length).toBeGreaterThan(0);
  });

  it('should name the data type of every supported file kind', () => {
    renderWithIntl(
      <ImportHistory
        page={page({
          batches: [
            ordersImport,
            {
              ...ordersImport,
              id: 'batch-2',
              fileKind: 'tiktok_shop_income',
            },
            {
              ...ordersImport,
              id: 'batch-3',
              fileKind: 'tiktok_shop_unsettled',
            },
            {
              ...ordersImport,
              id: 'batch-4',
              fileKind: 'tiktok_shop_affiliate',
            },
          ],
        })}
      />,
    );

    expect(
      screen.getAllByText('TikTok Shop settlement (income)').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('TikTok Shop unsettled orders').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('TikTok Shop affiliate orders').length,
    ).toBeGreaterThan(0);
  });

  it('should cut a long file name and keep the full name in its title', () => {
    const longName = `${'report-'.repeat(12)}fake.csv`;
    renderWithIntl(
      <ImportHistory
        page={page({ batches: [{ ...ordersImport, fileName: longName }] })}
      />,
    );

    const cell = screen.getAllByTitle(longName)[0];
    expect(cell.className).toContain('truncate');
  });

  it('should show an empty note when no file has been imported', () => {
    renderWithIntl(<ImportHistory page={page({ batches: [] })} />);

    expect(
      screen.getByText('No file has been imported yet.'),
    ).toBeInTheDocument();
  });

  it('should show the rows-per-page footer and the range, as the other tables do', () => {
    renderWithIntl(
      <ImportHistory
        page={page({
          paging: {
            page: 1,
            pageSize: 15,
            pageCount: 2,
            total: 16,
            from: 1,
            to: 15,
          },
        })}
      />,
    );

    expect(screen.getByText('Rows per page')).toBeInTheDocument();
    expect(screen.getByText('1–15 of 16')).toBeInTheDocument();
  });

  it('should link to the next page and keep the history tab in the link', () => {
    renderWithIntl(
      <ImportHistory
        page={page({
          paging: {
            page: 1,
            pageSize: 15,
            pageCount: 2,
            total: 16,
            from: 1,
            to: 15,
          },
        })}
      />,
    );

    const next = screen.getByRole('link', { name: 'Next page' });
    expect(next).toHaveAttribute(
      'href',
      expect.stringContaining('tab=history'),
    );
    expect(next).toHaveAttribute('href', expect.stringContaining('page=2'));
  });
});
