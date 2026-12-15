import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveStockReturn } from '@/services';
import type { WaitingReturn } from '@/types';
import { renderWithIntl } from '../../__tests__/intl';
import { StockReturns } from '..';

const onePage = (total: number) => ({
  page: 1,
  pageSize: 15,
  pageCount: 1,
  total,
  from: total === 0 ? 0 : 1,
  to: total,
});
vi.mock('@/components/InventoryPagination', () => ({
  InventoryPagination: () => null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/services', () => ({
  resolveStockReturn: vi.fn(() => Promise.resolve()),
}));

afterEach(() => {
  cleanup();
});

const row = (overrides: Partial<WaitingReturn>): WaitingReturn => ({
  id: 'return-1',
  skuId: 'sku-1',
  skuCode: 'AO-01',
  platformOrderId: 'FAKE-7001',
  quantity: 2,
  createdAt: '2026-12-01T02:00:00.000Z',
  isLongWait: false,
  ...overrides,
});

describe('StockReturns', () => {
  it('should list each waiting return with its item and units', () => {
    renderWithIntl(
      <StockReturns paging={onePage(1)} rows={[row({})]} canEdit={false} />,
    );

    expect(screen.getByText('AO-01')).toBeInTheDocument();
    expect(screen.getByText('FAKE-7001')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('should highlight a return waiting more than 7 days', () => {
    renderWithIntl(
      <StockReturns
        paging={onePage(1)}
        rows={[row({ isLongWait: true })]}
        canEdit={false}
      />,
    );

    expect(screen.getByText('Waiting more than 7 days')).toBeInTheDocument();
  });

  it('should offer the three choices to the Admin', () => {
    renderWithIntl(
      <StockReturns paging={onePage(1)} rows={[row({})]} canEdit />,
    );

    expect(
      screen.getByRole('button', { name: 'Sellable' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Damaged' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Not received' }),
    ).toBeInTheDocument();
  });

  it('should offer no choice to a User', () => {
    renderWithIntl(
      <StockReturns paging={onePage(1)} rows={[row({})]} canEdit={false} />,
    );

    expect(
      screen.queryByRole('button', { name: 'Sellable' }),
    ).not.toBeInTheDocument();
  });

  it('should pick the damage reason from the app dropdown, not a native select', async () => {
    const user = userEvent.setup();
    const { container } = renderWithIntl(
      <StockReturns paging={onePage(1)} rows={[row({})]} canEdit />,
    );

    await user.click(screen.getByRole('button', { name: 'Damaged' }));
    expect(container.querySelector('select')).toBeNull();

    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(
      screen.getByRole('option', { name: 'Expired or unsellable' }),
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(resolveStockReturn).toHaveBeenCalledWith('return-1', {
      choice: 'damaged',
      reasonCode: 'expired',
      note: undefined,
    });
  });

  it('should show the empty message when nothing waits for receipt', () => {
    renderWithIntl(<StockReturns paging={onePage(1)} rows={[]} canEdit />);

    expect(
      screen.getByText('No returns are waiting for receipt.'),
    ).toBeInTheDocument();
  });
});
