import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SlowProductRow, SlowProductsPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SlowProducts } from '.';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=weekly'),
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/sales',
}));

// The slow-selling list (T-52, plan R2): each item with the reasons it is slow, its figures and
// its stock cover. No rows gives the empty message.

afterEach(() => {
  cleanup();
  pushMock.mockReset();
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

    renderWithIntl(
      <SlowProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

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

    renderWithIntl(
      <SlowProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(screen.getByText('No sales in 30 days')).toBeTruthy();
  });

  it('should show the empty message when no item is slow-selling', () => {
    renderWithIntl(
      <SlowProducts page={{ rows: [] }} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(
      screen.getByText('No slow-selling products right now.'),
    ).toBeTruthy();
  });

  it('should show the day field with today as the latest day', () => {
    renderWithIntl(
      <SlowProducts page={{ rows: [] }} asOf="2026-11-11" today="2026-12-23" />,
    );

    const field = screen.getByLabelText('As of');
    expect((field as HTMLInputElement).value).toBe('2026-11-11');
    expect((field as HTMLInputElement).max).toBe('2026-12-23');
  });

  it('should show the current and previous windows for the chosen day', () => {
    renderWithIntl(
      <SlowProducts page={{ rows: [] }} asOf="2026-11-11" today="2026-12-23" />,
    );

    expect(
      screen.getByText(
        'Window: 2026-10-13 to 2026-11-11. Previous: 2026-09-13 to 2026-10-12.',
      ),
    ).toBeTruthy();
  });

  it('should move the windows to the chosen day', () => {
    renderWithIntl(
      <SlowProducts page={{ rows: [] }} asOf="2026-12-23" today="2026-12-23" />,
    );

    fireEvent.change(screen.getByLabelText('As of'), {
      target: { value: '2026-11-20' },
    });

    expect(pushMock).toHaveBeenCalledWith(
      '/sales?period=weekly&asOf=2026-11-20',
    );
  });

  it('should not move the windows while the year is still being typed', () => {
    renderWithIntl(
      <SlowProducts page={{ rows: [] }} asOf="2026-12-23" today="2026-12-23" />,
    );

    fireEvent.change(screen.getByLabelText('As of'), {
      target: { value: '0006-11-20' },
    });

    expect(pushMock).not.toHaveBeenCalled();
  });
});
