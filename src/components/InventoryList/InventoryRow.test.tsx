import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItemView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryRow } from './InventoryRow';

afterEach(() => {
  cleanup();
});

const item = (overrides: Partial<InventoryItemView> = {}): InventoryItemView =>
  ({
    id: 'sku-1',
    name: 'Ao so mi',
    code: 'AO-01',
    variant: '',
    categoryName: null,
    sellingPrice: null,
    stock: 10,
    beyondStock: 0,
    reorderLevel: null,
    status: 'active',
    openingStockEntered: true,
    trackingMode: 'quantity',
    optionNames: [],
    optionValues: [],
    purchaseUnit: null,
    leadTimeDays: null,
    safetyStock: 0,
    ...overrides,
  }) as InventoryItemView;

const renderRow = (row: InventoryItemView, canEdit: boolean) => {
  const onViewLots = vi.fn();
  const onAdjustStock = vi.fn();
  renderWithIntl(
    <table>
      <tbody>
        <InventoryRow
          item={row}
          canEdit={canEdit}
          onEdit={() => {}}
          onToggle={() => {}}
          onEnterStock={() => {}}
          onAdjustStock={onAdjustStock}
          onViewLots={onViewLots}
          onViewHistory={() => {}}
        />
      </tbody>
    </table>,
  );
  return { onViewLots, onAdjustStock };
};

describe('InventoryRow history button', () => {
  it('should offer the stock history of an item to a User as well as an Admin', () => {
    renderRow(item(), false);

    expect(
      screen.getByRole('button', { name: 'View history' }),
    ).toBeInTheDocument();
  });
});

describe('InventoryRow lots button', () => {
  it('should offer the lots of a lot-tracked item to a User, who cannot edit', async () => {
    const { onViewLots } = renderRow(item({ trackingMode: 'lot' }), false);

    await userEvent.click(screen.getByRole('button', { name: 'Lots' }));

    expect(onViewLots).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sku-1' }),
    );
  });

  it('should not offer lots for an item tracked by quantity only', () => {
    renderRow(item({ trackingMode: 'quantity' }), false);

    expect(screen.queryByRole('button', { name: 'Lots' })).toBeNull();
  });

  it('should offer Adjust stock on a counted item to an Admin', async () => {
    const { onAdjustStock } = renderRow(
      item({ openingStockEntered: true }),
      true,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Adjust stock' }));

    expect(onAdjustStock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sku-1' }),
    );
  });

  it('should not offer Adjust stock to a User', () => {
    renderRow(item({ openingStockEntered: true }), false);

    expect(screen.queryByRole('button', { name: 'Adjust stock' })).toBeNull();
  });
});

describe('InventoryRow reorder level', () => {
  it('should label a manual reorder level as set manually', () => {
    renderRow(item({ reorderLevel: 40 }), false);

    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('Set manually')).toBeInTheDocument();
  });

  it('should not label a row with no manual reorder level', () => {
    renderRow(item({ reorderLevel: null }), false);

    expect(screen.queryByText('Set manually')).toBeNull();
  });
});

describe('InventoryRow expiring lot', () => {
  it('should mark the whole row red when the item has an expiring lot', () => {
    renderRow(item({ hasExpiringLot: true }), false);

    expect(screen.getByRole('row')).toHaveClass('bg-error-soft');
  });

  it('should leave the row plain when no lot is expiring', () => {
    renderRow(item({ hasExpiringLot: false }), false);

    expect(screen.getByRole('row')).not.toHaveClass('bg-error-soft');
  });
});
