import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SalesByItemPage, SalesByItemRow } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SalesPlatforms } from '.';

afterEach(() => {
  cleanup();
});

const item = (overrides: Partial<SalesByItemRow>): SalesByItemRow => ({
  itemId: 'sku-ao',
  itemName: 'Ao AO-1',
  units: 2,
  revenue: 1_000_000,
  platformFees: 153_846,
  costOfGoods: 400_000,
  returnCost: 0,
  profit: 446_154,
  margin: 0.446154,
  beforeAds: true,
  ...overrides,
});

const unlinked = item({
  itemId: null,
  itemName: 'Chưa liên kết',
  units: 1,
  revenue: 300_000,
  platformFees: 46_154,
  costOfGoods: null,
  profit: null,
  margin: null,
});

const page: SalesByItemPage = {
  items: [item({}), unlinked],
  platforms: [],
};

// The Platforms tab (T-50): items with their figures, a click filters the view to an item, and
// the platform comparison shows only with two or more platforms (spec Q-SAL-5).
describe('SalesPlatforms', () => {
  it('should list each item and the unlinked row with its figures', () => {
    renderWithIntl(<SalesPlatforms page={page} />);

    expect(screen.getByRole('button', { name: 'Ao AO-1' })).toBeTruthy();
    expect(screen.getByText('Chưa liên kết')).toBeTruthy();
    expect(screen.getByText('446,154 ₫')).toBeTruthy();
  });

  it('should mark an item as selected when it is clicked', () => {
    renderWithIntl(<SalesPlatforms page={page} />);

    const button = screen.getByRole('button', { name: 'Ao AO-1' });
    expect(button.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(button);

    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('should show the platform comparison only with two or more platforms', () => {
    renderWithIntl(<SalesPlatforms page={page} />);
    expect(screen.queryByText('Platform comparison')).toBeNull();

    cleanup();
    renderWithIntl(
      <SalesPlatforms
        page={{
          items: page.items,
          platforms: [
            {
              platform: 'tiktok_shop',
              revenue: 1_300_000,
              orders: 1,
              averageOrderValue: 1_300_000,
              cancelRate: 0,
              returnRate: 0,
              failedDeliveryRate: 0,
              feeRate: 0.1,
              costOfGoodsRate: 0.3,
              contributionProfit: 700_000,
              contributionMargin: 0.53,
            },
            {
              platform: 'shopee',
              revenue: 200_000,
              orders: 1,
              averageOrderValue: 200_000,
              cancelRate: 0,
              returnRate: 0,
              failedDeliveryRate: 0,
              feeRate: null,
              costOfGoodsRate: null,
              contributionProfit: null,
              contributionMargin: null,
            },
          ],
        }}
      />,
    );
    expect(screen.getByText('Platform comparison')).toBeTruthy();
  });
});
