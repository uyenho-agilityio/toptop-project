import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SlowProductRow, SlowProductsPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SlowProducts } from '.';

// The slow-selling list (T-52, plan R2): each item with the reasons it is slow, its figures and
// its stock cover. No rows gives the empty message.

afterEach(() => {
  cleanup();
});

const row = (overrides: Partial<SlowProductRow>): SlowProductRow => ({
  itemId: 'ao',
  itemName: 'Ao AO-1',
  ordersNow: 1,
  revenueNow: 200_000,
  revenuePrior: 1_000_000,
  unitsNow: 2,
  stock: 100,
  reasons: ['few_orders', 'down', 'long_stock'],
  daysOfCover: 1500,
  ...overrides,
});

describe('SlowProducts', () => {
  it('should show the reason for each slow-selling item', () => {
    const page: SlowProductsPage = { rows: [row({})] };

    renderWithIntl(<SlowProducts page={page} />);

    expect(screen.getByText('Ao AO-1')).toBeTruthy();
    expect(screen.getByText('Few orders')).toBeTruthy();
    expect(screen.getByText('Down vs previous period')).toBeTruthy();
    expect(screen.getByText('Long-held stock')).toBeTruthy();
  });

  it('should show "no sales" instead of a cover when nothing sold in 30 days', () => {
    const page: SlowProductsPage = {
      rows: [
        row({
          itemName: 'Non NON-1',
          ordersNow: 0,
          unitsNow: 0,
          revenueNow: 0,
          revenuePrior: 0,
          stock: 50,
          reasons: ['few_orders', 'long_stock'],
          daysOfCover: null,
        }),
      ],
    };

    renderWithIntl(<SlowProducts page={page} />);

    expect(screen.getByText('No sales in 30 days')).toBeTruthy();
  });

  it('should show the empty message when no item is slow-selling', () => {
    renderWithIntl(<SlowProducts page={{ rows: [] }} />);

    expect(
      screen.getByText('No slow-selling products right now.'),
    ).toBeTruthy();
  });
});
