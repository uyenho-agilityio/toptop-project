import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GrowthMatrixPage, MatrixDot } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { GrowthMatrix } from '.';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=weekly'),
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/sales/matrix',
  Link: ({ children }: { children: unknown }) => children,
}));

// The growth and margin matrix (T-142, plan S4): the quadrant counts, the comparison window, the
// "before ads" note, and the separate list of items not plotted, one page at a time (Q-SAL-8).

afterEach(() => {
  cleanup();
});

const dot = (overrides: Partial<MatrixDot>): MatrixDot => ({
  itemId: 'ao',
  itemName: 'Ao AO-1',
  revenue: 1_000_000,
  growth: 1,
  margin: 0.446154,
  quadrant: 'star',
  ...overrides,
});

const page = (overrides: Partial<GrowthMatrixPage> = {}): GrowthMatrixPage => ({
  from: '2026-11-10',
  to: '2026-11-16',
  previousFrom: '2026-11-03',
  previousTo: '2026-11-09',
  marginTarget: 0.1,
  dots: [
    dot({ itemId: 'ao', itemName: 'Ao AO-1', quadrant: 'star' }),
    dot({
      itemId: 'quan',
      itemName: 'Quan QUAN-1',
      growth: -0.2,
      margin: 0.05,
      quadrant: 'review',
    }),
  ],
  excluded: [
    { itemId: 'sku-x', itemName: 'Mu MU-1', reason: 'no_cost' },
    { itemId: null, itemName: 'Chưa liên kết', reason: 'unlinked' },
  ],
  excludedPaging: {
    page: 1,
    pageSize: 15,
    pageCount: 1,
    total: 2,
    from: 1,
    to: 2,
  },
  ...overrides,
});

describe('GrowthMatrix', () => {
  it('should show the comparison window and the before ads note', () => {
    renderWithIntl(<GrowthMatrix page={page()} />);

    expect(
      screen.getByText('2026-11-10 to 2026-11-16 vs 2026-11-03 to 2026-11-09'),
    ).toBeInTheDocument();
    expect(screen.getByText(/before ads/i)).toBeInTheDocument();
  });

  it('should count the dots in each quadrant', () => {
    renderWithIntl(<GrowthMatrix page={page()} />);

    const legend = screen.getByRole('list', { name: 'Quadrants' });
    expect(within(legend).getByText('Star: 1')).toBeInTheDocument();
    expect(within(legend).getByText('Cash cow: 0')).toBeInTheDocument();
    expect(within(legend).getByText('Question mark: 0')).toBeInTheDocument();
    expect(within(legend).getByText('Review: 1')).toBeInTheDocument();
  });

  it('should list each item not plotted with its reason', () => {
    renderWithIntl(<GrowthMatrix page={page()} />);

    expect(screen.getByText('Mu MU-1')).toBeInTheDocument();
    expect(screen.getByText('No cost of goods')).toBeInTheDocument();
    expect(screen.getByText('Chưa liên kết')).toBeInTheDocument();
    expect(screen.getByText('Not linked to an item')).toBeInTheDocument();
  });

  it('should show the empty message when no item can be plotted', () => {
    renderWithIntl(
      <GrowthMatrix
        page={page({
          dots: [],
          excluded: [],
          excludedPaging: {
            page: 1,
            pageSize: 15,
            pageCount: 1,
            total: 0,
            from: 0,
            to: 0,
          },
        })}
      />,
    );

    expect(
      screen.getByText('No items can be plotted in this period.'),
    ).toBeInTheDocument();
  });
});
