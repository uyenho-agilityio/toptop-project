import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeeCheckPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { FeeCheck } from '.';

// The fee check list (T-144). Flagged orders with the check, the not-available state when no fee
// rate is configured, and the empty state. Fake data only.

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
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
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
    usePathname: () => '/finance/fee-check',
  };
});

afterEach(() => {
  cleanup();
});

const emptyPage: FeeCheckPage = {
  from: '2026-11-10',
  to: '2026-11-16',
  rows: [],
  total: 0,
  unavailable: 0,
  paging: { page: 1, pageSize: 20, pageCount: 1, total: 0, from: 0, to: 0 },
};

describe('FeeCheck', () => {
  it('should show the empty state when no order is flagged in the period', () => {
    renderWithIntl(<FeeCheck page={emptyPage} />);

    expect(
      screen.getByText('No flagged orders in this period.'),
    ).toBeInTheDocument();
  });

  it('should show not available yet when settled orders have no fee rate configured', () => {
    renderWithIntl(<FeeCheck page={{ ...emptyPage, unavailable: 2 }} />);

    expect(
      screen.getByText(
        'Not available yet: set the fee and shipping rates in Cost settings.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('No flagged orders in this period.'),
    ).not.toBeInTheDocument();
  });

  it('should list a flagged shipping order with its order ID and check', () => {
    renderWithIntl(
      <FeeCheck
        page={{
          ...emptyPage,
          total: 1,
          rows: [
            {
              platformOrderId: 'ORD-SHIP-1',
              platform: 'tiktok_shop',
              check: 'shipping',
              expected: 20000,
              actual: 32000,
              difference: 12000,
              topLine: 'shipping',
              weightKg: 1.5,
            },
          ],
          paging: {
            page: 1,
            pageSize: 20,
            pageCount: 1,
            total: 1,
            from: 1,
            to: 1,
          },
        }}
      />,
    );

    const row = screen.getByRole('row', { name: /ORD-SHIP-1/ });
    expect(
      within(row).getByText('Shipping', { selector: 'td:nth-child(2)' }),
    ).toBeInTheDocument();
    expect(within(row).getByText('1.5 kg')).toBeInTheDocument();
  });

  it('should show the expected, actual and difference amounts and the line that differs', () => {
    renderWithIntl(
      <FeeCheck
        page={{
          ...emptyPage,
          total: 1,
          rows: [
            {
              platformOrderId: 'ORD-FEE-1',
              platform: 'tiktok_shop',
              check: 'fee',
              expected: 200000,
              actual: 240000,
              difference: 40000,
              topLine: 'platform',
              weightKg: null,
            },
          ],
          paging: {
            page: 1,
            pageSize: 20,
            pageCount: 1,
            total: 1,
            from: 1,
            to: 1,
          },
        }}
      />,
    );

    const row = screen.getByRole('row', { name: /ORD-FEE-1/ });
    expect(within(row).getByText('Fees')).toBeInTheDocument();
    expect(within(row).getByText('200,000 ₫')).toBeInTheDocument();
    expect(within(row).getByText('240,000 ₫')).toBeInTheDocument();
    expect(within(row).getByText('40,000 ₫')).toBeInTheDocument();
    expect(within(row).getByText('Platform fee')).toBeInTheDocument();
  });
});
