import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopProductRow, TopProductsPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { TopProducts } from '.';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=month&top=10'),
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
    useRouter: () => ({ push: pushMock }),
    usePathname: () => '/sales',
  };
});

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

const row = (overrides: Partial<TopProductRow>): TopProductRow => ({
  key: 'item:ao',
  itemId: 'ao',
  itemName: 'Ao AO-1',
  quantity: 5,
  revenue: 1_950_000,
  ...overrides,
});

const page: TopProductsPage = {
  byRevenue: [
    row({}),
    row({
      key: 'item:quan',
      itemId: 'quan',
      itemName: 'Quan QUAN-1',
      revenue: 900_000,
      quantity: 3,
    }),
  ],
  byQuantity: [
    row({}),
    row({
      key: 'item:quan',
      itemId: 'quan',
      itemName: 'Quan QUAN-1',
      revenue: 900_000,
      quantity: 3,
    }),
  ],
};

describe('TopProducts', () => {
  it('should show both rankings with the item name of each row', () => {
    renderWithIntl(<TopProducts page={page} />);

    expect(screen.getByText('Top products by revenue')).toBeTruthy();
    expect(screen.getByText('Top products by quantity')).toBeTruthy();
    expect(screen.getAllByText('Ao AO-1')).toHaveLength(2);
    expect(screen.getAllByText('Quan QUAN-1')).toHaveLength(2);
  });

  it('should show the revenue in the revenue list and the quantity in the quantity list', () => {
    renderWithIntl(<TopProducts page={page} />);

    expect(screen.getByText(/1,950,000/)).toBeTruthy();
    expect(screen.getByText(/900,000/)).toBeTruthy();
    expect(screen.getAllByText('5')).toHaveLength(1);
    expect(screen.getAllByText('3')).toHaveLength(1);
  });

  it('should show the unlinked row with its own name', () => {
    renderWithIntl(
      <TopProducts
        page={{
          byRevenue: [
            row({
              itemId: null,
              itemName: 'Chưa liên kết',
              revenue: 100_000,
              quantity: 1,
            }),
          ],
          byQuantity: [
            row({
              itemId: null,
              itemName: 'Chưa liên kết',
              revenue: 100_000,
              quantity: 1,
            }),
          ],
        }}
      />,
    );

    expect(screen.getAllByText('Chưa liên kết')).toHaveLength(2);
  });

  it('should show the chosen list size in the size select', () => {
    renderWithIntl(<TopProducts page={page} />);

    expect(
      screen.getByRole('combobox', { name: 'Rows to show' }).textContent,
    ).toContain('10');
  });

  it('should show an empty message when no order is in the period', () => {
    renderWithIntl(<TopProducts page={{ byRevenue: [], byQuantity: [] }} />);

    expect(screen.getByText('No sales in this period yet.')).toBeTruthy();
  });
});
