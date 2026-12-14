import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryOverview } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryOverview as Overview } from '.';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
});

const overview = (
  overrides: Partial<InventoryOverview['summary']> = {},
  notCounted = 0,
): InventoryOverview => ({
  windowDays: 30,
  summary: {
    products: 4,
    items: 6,
    quantity: 120,
    lowStock: 2,
    outOfStock: 1,
    slowMoving: 3,
    beyondStockItems: 1,
    notCounted,
    stockValue: 2_500_000,
    ...overrides,
  },
  notCountedItems: Array.from({ length: notCounted }, (_, index) => ({
    skuId: `sku-${index}`,
    name: `Item ${index}`,
    variant: null,
    code: `C-${index}`,
    unit: 'cai',
  })),
});

const tile = (label: string) => screen.getByRole('region', { name: label });

describe('InventoryOverview: the totals', () => {
  it('should show each total with its figure', () => {
    renderWithIntl(<Overview overview={overview()} canEdit={false} />);

    expect(within(tile('Products')).getByText('4')).toBeTruthy();
    expect(within(tile('Items')).getByText('6')).toBeTruthy();
    expect(within(tile('Total quantity')).getByText('120')).toBeTruthy();
    expect(within(tile('Low stock')).getByText('2')).toBeTruthy();
    expect(within(tile('Out of stock')).getByText('1')).toBeTruthy();
    expect(within(tile('Slow-moving')).getByText('3')).toBeTruthy();
  });

  it('should show the stock value when the viewer may see it', () => {
    renderWithIntl(<Overview overview={overview()} canEdit={false} />);

    expect(tile('Stock value')).toBeTruthy();
  });

  it('should leave the stock value out for a viewer without the Suppliers permission', () => {
    renderWithIntl(
      <Overview overview={overview({ stockValue: null })} canEdit={false} />,
    );

    expect(screen.queryByRole('region', { name: 'Stock value' })).toBeNull();
  });
});

describe('InventoryOverview: sold beyond stock and opening stock', () => {
  it('should show the items sold beyond stock as a link to resolve them', () => {
    renderWithIntl(<Overview overview={overview()} canEdit={false} />);

    const link = within(tile('Items sold beyond stock')).getByRole('link');
    expect(link.getAttribute('href')).toBe('/inventory?beyond=1');
    expect(within(tile('Items sold beyond stock')).getByText('1')).toBeTruthy();
  });

  it('should show the items whose opening stock is not entered, with a bulk entry button for the Admin', () => {
    renderWithIntl(<Overview overview={overview({}, 2)} canEdit />);

    expect(screen.getByText('2 items: Opening stock not entered')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bulk entry' })).toBeTruthy();
  });

  it('should show no bulk entry button to a User', () => {
    renderWithIntl(<Overview overview={overview({}, 2)} canEdit={false} />);

    expect(screen.queryByRole('button', { name: 'Bulk entry' })).toBeNull();
  });

  it('should show no opening stock notice when every item is counted', () => {
    renderWithIntl(<Overview overview={overview()} canEdit />);

    expect(screen.queryByText(/Opening stock not entered/)).toBeNull();
  });
});

describe('InventoryOverview: explanations and window', () => {
  it('should give each total an "i" button that names it', () => {
    renderWithIntl(<Overview overview={overview()} canEdit={false} />);

    expect(
      screen.getByRole('button', { name: 'About Low stock' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'About Items sold beyond stock' }),
    ).toBeTruthy();
  });

  it('should mark the chosen slow-moving window', () => {
    renderWithIntl(
      <Overview overview={{ ...overview(), windowDays: 60 }} canEdit={false} />,
    );

    const current = within(tile('Slow-moving')).getByRole('link', {
      current: 'page',
    });
    expect(current.textContent).toBe('60 days');
  });
});
