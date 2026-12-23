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
  key: 'shop-1:P-1',
  shopId: 'shop-1',
  shopName: 'Shop TikTok',
  sku: 'P-1',
  productName: 'Ao trang',
  revenue: 1_000_000,
  quantity: 2,
  ...overrides,
});

const page: TopProductsPage = {
  byRevenue: [
    row({}),
    row({
      key: 'shop-1:P-2',
      sku: 'P-2',
      productName: 'Quan den',
      revenue: 600_000,
      quantity: 2,
    }),
  ],
  byQuantity: [
    row({
      key: 'shop-1:P-2',
      sku: 'P-2',
      productName: 'Quan den',
      revenue: 600_000,
      quantity: 2,
    }),
    row({}),
  ],
};

describe('TopProducts', () => {
  it('should show both rankings with the product name, SKU and shop of each row', () => {
    renderWithIntl(<TopProducts page={page} />);

    expect(screen.getByText('Top products by revenue')).toBeTruthy();
    expect(screen.getByText('Top products by quantity')).toBeTruthy();
    expect(screen.getAllByText('Ao trang')).toHaveLength(2);
    expect(screen.getAllByText('P-2')).toHaveLength(2);
    expect(screen.getAllByText('Shop TikTok')).toHaveLength(4);
  });

  it('should show the revenue of the revenue list and the quantity of the quantity list', () => {
    renderWithIntl(<TopProducts page={page} />);

    expect(screen.getByText(/1,000,000/)).toBeTruthy();
    expect(screen.getByText(/600,000/)).toBeTruthy();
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
