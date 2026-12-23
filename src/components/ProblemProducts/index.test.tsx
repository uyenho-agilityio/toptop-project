import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProblemProductRow, ProblemProductsPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ProblemProducts } from '.';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=weekly'),
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/sales',
}));

// The products with problems (T-53, plan S4): each product with the reasons it is flagged for,
// the reason written with its figures. No rows gives the empty message.

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

const row = (overrides: Partial<ProblemProductRow>): ProblemProductRow => ({
  itemId: 'ao',
  itemName: 'Ao AO-1',
  placedNow: 10,
  endedNow: 1,
  outcomeCounts: { failed_delivery: 1 },
  revenueNow: 900_000,
  revenuePrior: 1_000_000,
  unitsNow: 9,
  stock: 100,
  reasons: ['high_cancel_return'],
  mainOutcome: 'failed_delivery',
  daysOfCover: 333,
  ...overrides,
});

describe('ProblemProducts', () => {
  it('should show the cancel or return reason with its rate and main outcome', () => {
    const page: ProblemProductsPage = { rows: [row({})] };

    renderWithIntl(
      <ProblemProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(screen.getByText('Ao AO-1')).toBeTruthy();
    expect(
      screen.getByText('10% cancelled or returned, mostly failed delivery'),
    ).toBeTruthy();
  });

  it('should show the sharp drop reason with the percent down', () => {
    const page: ProblemProductsPage = {
      rows: [
        row({
          itemId: 'quan',
          itemName: 'Quan QUAN-1',
          reasons: ['sharp_drop'],
          mainOutcome: null,
          endedNow: 0,
          placedNow: 3,
          outcomeCounts: {},
          revenueNow: 350_000,
          revenuePrior: 600_000,
        }),
      ],
    };

    renderWithIntl(
      <ProblemProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(
      screen.getByText('Revenue down 42% vs previous period'),
    ).toBeTruthy();
  });

  it('should show the out of stock reason with the units sold', () => {
    const page: ProblemProductsPage = {
      rows: [
        row({
          itemId: 'mu',
          itemName: 'Mu MU-1',
          reasons: ['out_of_stock'],
          stock: 0,
          unitsNow: 3,
          daysOfCover: 0,
        }),
      ],
    };

    renderWithIntl(
      <ProblemProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(screen.getByText('Out of stock, sold 3 in 30 days')).toBeTruthy();
  });

  it('should show the nearly out reason with the days of stock left', () => {
    const page: ProblemProductsPage = {
      rows: [
        row({
          itemId: 'dep',
          itemName: 'Dep DEP-1',
          reasons: ['nearly_out'],
          stock: 7,
          unitsNow: 30,
          daysOfCover: 7,
        }),
      ],
    };

    renderWithIntl(
      <ProblemProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(screen.getByText('7 days of stock left')).toBeTruthy();
  });

  it('should show every reason of a product', () => {
    const page: ProblemProductsPage = {
      rows: [
        row({
          reasons: ['high_cancel_return', 'nearly_out'],
          stock: 7,
          unitsNow: 30,
          daysOfCover: 7,
        }),
      ],
    };

    renderWithIntl(
      <ProblemProducts page={page} asOf="2026-12-23" today="2026-12-23" />,
    );

    expect(
      screen.getByText('10% cancelled or returned, mostly failed delivery'),
    ).toBeTruthy();
    expect(screen.getByText('7 days of stock left')).toBeTruthy();
  });

  it('should show the empty message when no product has a problem', () => {
    renderWithIntl(
      <ProblemProducts
        page={{ rows: [] }}
        asOf="2026-12-23"
        today="2026-12-23"
      />,
    );

    expect(
      screen.getByText('No products with problems right now.'),
    ).toBeTruthy();
  });

  it('should move the page to the chosen day', () => {
    renderWithIntl(
      <ProblemProducts
        page={{ rows: [] }}
        asOf="2026-12-23"
        today="2026-12-23"
      />,
    );

    fireEvent.change(screen.getByDisplayValue('2026-12-23'), {
      target: { value: '2026-12-10' },
    });

    expect(pushMock).toHaveBeenCalledWith(
      '/sales?period=weekly&asOf=2026-12-10',
    );
  });
});
