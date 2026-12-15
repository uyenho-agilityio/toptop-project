import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { SupplierAnalysis } from '.';

// The supplier analysis (T-81, spec m3-suppliers "Analysis"). Each figure has an "i" that
// explains it. A User without the Suppliers permission sees nothing (Q-PERM-2, Q-PERM-3).

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('period=custom&from=2026-12-01'),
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
    useRouter: () => ({ push: vi.fn() }),
    usePathname: () => '/supplier',
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (body: unknown, status = 200) => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json(body, { status })),
  );
};

const page = <T,>(rows: T[]) => ({
  rows,
  paging: {
    page: 1,
    pageSize: 15,
    pageCount: 1,
    total: rows.length,
    from: rows.length === 0 ? 0 : 1,
    to: rows.length,
  },
});

const analysis = {
  range: { from: '2026-12-01', to: '2026-12-10' },
  items: [{ skuId: 'sku-1', code: 'AO-01', name: 'Ao so mi' }],
  figures: {
    purchaseValue: { amount: 300000, count: 2 },
    incoming: { amount: 120000, count: 1 },
    owed: { amount: 550000, count: 3 },
    dueSoon: { amount: 0, count: 0 },
    overdue: { amount: 300000, count: 1 },
  },
  suppliers: page([
    {
      supplierId: 's-a',
      supplierName: 'Xuong May Minh',
      value: 200000,
      owed: 450000,
      lastOrderDate: '2026-12-02',
    },
  ]),
  history: null,
  latest: page([
    {
      recordNumber: 'PR-0003',
      orderDate: '2026-12-09',
      supplierName: 'Xuong May Minh',
      status: 'waiting',
      total: 120000,
    },
  ]),
};

describe('SupplierAnalysis', () => {
  it('should show the purchase value with its record count', async () => {
    mockFetch(analysis);

    renderWithIntl(<SupplierAnalysis />);

    const card = await screen.findByRole('region', {
      name: 'Total purchase value',
    });
    expect(within(card).getByText('300,000 ₫')).toBeInTheDocument();
    expect(within(card).getByText('2 records')).toBeInTheDocument();
  });

  it('should explain a figure behind its "i" button, and hide the explanation again', async () => {
    mockFetch(analysis);
    renderWithIntl(<SupplierAnalysis />);

    const button = await screen.findByRole('button', {
      name: 'About Total purchase value',
    });
    expect(
      screen.queryByText(/quantity that arrived times the unit price/),
    ).not.toBeInTheDocument();

    await userEvent.click(button);
    expect(
      screen.getByText(/quantity that arrived times the unit price/),
    ).toBeInTheDocument();

    await userEvent.click(button);
    expect(
      screen.queryByText(/quantity that arrived times the unit price/),
    ).not.toBeInTheDocument();
  });

  it('should list each supplier with its purchase value and what is still owed', async () => {
    mockFetch(analysis);

    renderWithIntl(<SupplierAnalysis />);

    // The supplier also appears in the latest purchases; the first match is the supplier table.
    const [supplierCell] = await screen.findAllByText('Xuong May Minh');
    const row = supplierCell.closest('tr');
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLElement).getByText('200,000 ₫'),
    ).toBeInTheDocument();
    expect(
      within(row as HTMLElement).getByText('450,000 ₫'),
    ).toBeInTheDocument();
  });

  it('should ask for an item before showing the price history, then show its rows', async () => {
    mockFetch(analysis);
    renderWithIntl(<SupplierAnalysis />);

    expect(
      await screen.findByText(
        'Choose an item to see its received unit prices.',
      ),
    ).toBeInTheDocument();

    mockFetch({
      ...analysis,
      history: page([
        {
          recordNumber: 'PR-0001',
          orderDate: '2026-12-02',
          supplierName: 'Xuong May Minh',
          unitPrice: 100000,
          purchaseUnitName: null,
        },
      ]),
    });
    cleanup();
    renderWithIntl(<SupplierAnalysis />);

    expect(await screen.findByText('PR-0001')).toBeInTheDocument();
    expect(screen.getByText('100,000 ₫')).toBeInTheDocument();
  });

  it('should show the latest purchases with their status', async () => {
    mockFetch(analysis);

    renderWithIntl(<SupplierAnalysis />);

    expect(await screen.findByText('PR-0003')).toBeInTheDocument();
    expect(screen.getByText('Waiting for delivery')).toBeInTheDocument();
  });

  it('should show nothing to a User without the Suppliers permission', async () => {
    mockFetch({ error: 'No access' }, 403);

    renderWithIntl(<SupplierAnalysis />);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.queryByText('Analysis')).not.toBeInTheDocument();
    expect(screen.queryByText('300,000 ₫')).not.toBeInTheDocument();
  });
});

describe('SupplierAnalysis figure explanations', () => {
  it.each([
    ['Incoming', /Waiting-for-delivery records in the period/],
    ['Still owed', /What the Business still owes suppliers/],
    ['Due within 7 days', /due date is 7 days away or less/],
    ['Overdue', /past their due date/],
  ])(
    'should open the explanation of %s behind its "i" button',
    async (label, explanation) => {
      mockFetch(analysis);
      renderWithIntl(<SupplierAnalysis />);

      const button = await screen.findByRole('button', {
        name: `About ${label}`,
      });
      expect(screen.queryByText(explanation)).not.toBeInTheDocument();

      await userEvent.click(button);
      expect(screen.getByText(explanation)).toBeInTheDocument();
    },
  );
});
