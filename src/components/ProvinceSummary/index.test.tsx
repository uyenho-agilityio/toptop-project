import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProvinceSummaryRow } from '@/utils';
import { renderWithIntl } from '../__tests__/intl';
import { ProvinceSummary } from '.';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=monthly'),
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/sales/provinces',
}));

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

const row = (overrides: Partial<ProvinceSummaryRow>): ProvinceSummaryRow => ({
  province: 'Hà Nội',
  isUnknown: false,
  orders: 40,
  failedDeliveryRate: 0.25,
  failedDeliveryRateCod: 0.3,
  failedDeliveryRatePrepaid: 0.05,
  returnRate: 0.1,
  failedDeliveryCountCod: 6,
  codOrders: 20,
  failedDeliveryCountPrepaid: 1,
  prepaidOrders: 20,
  returnCount: 4,
  returnCost: null,
  returnCostOrders: 4,
  returnCostMissingOrders: 4,
  littleData: false,
  rank: 1,
  ...overrides,
});

// Every province is numbered from 1; the first five are bold and the rest are greyed out;
// the unknown province comes last with no number (spec Q-SAL-6, T-140).
const rows: ProvinceSummaryRow[] = [
  row({ province: 'Hà Nội', rank: 1, failedDeliveryRate: 0.25 }),
  row({
    province: 'Lâm Đồng',
    orders: 12,
    rank: 2,
    littleData: true,
    failedDeliveryRate: 0.5,
  }),
  row({
    province: null,
    isUnknown: true,
    orders: 3,
    rank: null,
    littleData: true,
    failedDeliveryRate: 0.33,
  }),
];

describe('ProvinceSummary', () => {
  it('should show the ranked province first with its rates in percent', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    const table = screen.getByRole('table');
    const [firstRow] = within(table).getAllByRole('row').slice(1);
    expect(within(firstRow).getByText('Hà Nội')).toBeTruthy();
    expect(within(firstRow).getByText('25%')).toBeTruthy();
    expect(within(firstRow).getByText('30% (6/20)')).toBeTruthy();
  });

  it('should bold the first five provinces and grey the rest', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    const topRow = screen.getByText('Hà Nội').closest('tr');
    expect(topRow?.className).toContain('font-semibold');
    const unknownRow = screen.getByText('Province unknown').closest('tr');
    expect(unknownRow?.className).toContain('text-muted-foreground');
  });

  it('should number every province, little-data ones included', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    const littleRow = screen.getByText('Lâm Đồng').closest('tr');
    const [rankCell] = within(littleRow as HTMLElement).getAllByRole('cell');
    expect(rankCell.textContent).toBe('2');
    expect(screen.queryByText('Little data')).toBeNull();
  });

  it('should show the unsettled orders as the reason the return cost is missing, never 0', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    const [firstRow] = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(within(firstRow).getByText('4 not settled yet')).toBeTruthy();
  });

  it('should show the COD and Prepaid split columns only with All', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="cod" />);
    expect(screen.queryByText('Failed, COD')).toBeNull();
    expect(screen.queryByText('Failed, prepaid')).toBeNull();
    expect(screen.getByText('Failed delivery')).toBeTruthy();
  });

  it('should label the unknown province row', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    expect(screen.getByText('Province unknown')).toBeTruthy();
  });

  it('should write the payment filter to the URL and keep the period', () => {
    renderWithIntl(<ProvinceSummary rows={rows} payment="all" />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Payment' }));
    fireEvent.click(screen.getByRole('option', { name: 'COD' }));
    expect(pushMock).toHaveBeenCalledWith(
      '/sales/provinces?period=monthly&payment=cod',
    );
  });
});
