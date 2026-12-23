import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AbcProductsPage, AbcRow } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { AbcProducts } from '.';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=weekly'),
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/sales',
  Link: ({ children }: { children: unknown }) => children,
}));

// ABC classification (T-141, plan S4): each stock item with its group and suggested action, the
// 30-day note when the period was extended, and the separate list of zero or negative revenue.

afterEach(() => {
  cleanup();
});

const row = (overrides: Partial<AbcRow>): AbcRow => ({
  itemId: 'ao',
  itemName: 'Ao AO-1',
  revenue: 800_000,
  stock: 100,
  group: 'A',
  action: 'push',
  cumulativeShare: 0.8,
  ...overrides,
});

const pageOf = (overrides: Partial<AbcProductsPage> = {}): AbcProductsPage => ({
  from: '2026-11-01',
  to: '2026-11-30',
  isExtended: false,
  rows: [row({})],
  excluded: [],
  excludedPaging: {
    page: 1,
    pageSize: 15,
    pageCount: 1,
    total: 0,
    from: 0,
    to: 0,
  },
  ...overrides,
});

describe('AbcProducts', () => {
  it('should show each item with its group and suggested action', () => {
    renderWithIntl(
      <AbcProducts
        page={pageOf({
          rows: [
            row({}),
            row({
              itemId: 'mu',
              itemName: 'Mu MU-1',
              group: 'C',
              action: 'stop',
              stock: 0,
              cumulativeShare: 1,
            }),
          ],
        })}
      />,
    );

    expect(screen.getByText('Ao AO-1')).toBeTruthy();
    expect(screen.getByText('Push')).toBeTruthy();
    expect(screen.getByText('Mu MU-1')).toBeTruthy();
    expect(screen.getByText('Stop')).toBeTruthy();
  });

  it('should say the period was extended to the last 30 days when it was shorter', () => {
    renderWithIntl(
      <AbcProducts
        page={pageOf({
          from: '2026-10-27',
          to: '2026-11-25',
          isExtended: true,
        })}
      />,
    );

    expect(
      screen.getByText(
        'The period is shorter than 30 days, so the last 30 days are used (from 2026-10-27).',
      ),
    ).toBeTruthy();
  });

  it('should list zero and negative revenue items apart with their count', () => {
    renderWithIntl(
      <AbcProducts
        page={pageOf({
          excluded: [
            {
              itemId: 'dep',
              itemName: 'Dep DEP-1',
              revenue: 0,
              stock: 7,
            },
          ],
          excludedPaging: {
            page: 1,
            pageSize: 15,
            pageCount: 1,
            total: 1,
            from: 1,
            to: 1,
          },
        })}
      />,
    );

    expect(screen.getByText('Zero or negative revenue (1)')).toBeTruthy();
    expect(screen.getByText('Dep DEP-1')).toBeTruthy();
  });

  it('should show the empty message when no item has sales in the period', () => {
    renderWithIntl(<AbcProducts page={pageOf({ rows: [] })} />);

    expect(
      screen.getByText('No stock items with sales in this period.'),
    ).toBeTruthy();
  });
});
