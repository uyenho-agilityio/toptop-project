import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderListRow } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { OrderEditDialog } from './OrderEditDialog';

const updateManualOrderMock = vi.fn();

vi.mock('@/services', () => ({
  updateManualOrder: (...args: unknown[]) => updateManualOrderMock(...args),
}));

afterEach(() => {
  cleanup();
  updateManualOrderMock.mockReset();
});

const manualRow: OrderListRow = {
  lineId: 'line-1',
  orderId: 'order-1',
  platformOrderId: 'ORD-100',
  platform: 'tiktok_shop',
  shopName: 'Shop TikTok',
  orderTime: '2026-11-22T20:00:00.000Z',
  sku: 'SKU-RED',
  productName: 'Red mug',
  quantity: 2,
  price: 150_000,
  discount: 20_000,
  value: 280_000,
  status: 'completed',
  outcome: 'valid',
  source: 'manual',
};

const renderDialog = (row: OrderListRow = manualRow) => {
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  renderWithIntl(
    <OrderEditDialog row={row} onOpenChange={onOpenChange} onSaved={onSaved} />,
  );
  return { onSaved, onOpenChange };
};

describe('OrderEditDialog', () => {
  it('should show the current status of the hand-entered order and no outcome for a completed one', () => {
    renderDialog();

    expect(screen.getByRole('heading', { name: 'Edit order' })).toBeTruthy();
    expect(
      screen.getByRole('combobox', { name: 'New status' }).textContent,
    ).toContain('Completed');
    expect(screen.queryByRole('combobox', { name: 'New outcome' })).toBeNull();
  });

  it('should ask for an outcome only when the new status is cancelled or returned', async () => {
    renderDialog();

    await userEvent.click(screen.getByRole('combobox', { name: 'New status' }));
    await userEvent.click(screen.getByRole('option', { name: 'Returned' }));

    expect(screen.getByRole('combobox', { name: 'New outcome' })).toBeTruthy();
  });

  it('should save the new status and outcome, then report the saved values', async () => {
    updateManualOrderMock.mockResolvedValue({
      id: 'order-1',
      outcome: 'return_refund',
    });
    const { onSaved, onOpenChange } = renderDialog();

    await userEvent.click(screen.getByRole('combobox', { name: 'New status' }));
    await userEvent.click(screen.getByRole('option', { name: 'Returned' }));
    await userEvent.click(
      screen.getByRole('combobox', { name: 'New outcome' }),
    );
    await userEvent.click(
      screen.getByRole('option', { name: 'Return/refund' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith({
        status: 'returned',
        outcome: 'return_refund',
      }),
    );
    expect(updateManualOrderMock).toHaveBeenCalledWith('order-1', {
      status: 'returned',
      outcome: 'return_refund',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should keep the dialog open and say so when the save is refused', async () => {
    updateManualOrderMock.mockRejectedValue(new Error('conflict'));
    const { onSaved } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('The order could not be saved'),
    ).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
