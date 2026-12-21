import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItemView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryCard } from './InventoryCard';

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
    trackingMode: 'lot',
    optionNames: [],
    optionValues: [],
    purchaseUnit: null,
    leadTimeDays: null,
    safetyStock: 0,
    ...overrides,
  }) as InventoryItemView;

describe('InventoryCard lots button', () => {
  it('should offer the lots of a lot-tracked item on a small screen to a User', async () => {
    const onViewLots = vi.fn();
    renderWithIntl(
      <InventoryCard
        item={item()}
        canEdit={false}
        onEdit={() => {}}
        onToggle={() => {}}
        onEnterStock={() => {}}
        onAdjustStock={() => {}}
        onViewLots={onViewLots}
        onViewHistory={() => {}}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Lots' }));

    expect(onViewLots).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sku-1' }),
    );
  });
});

describe('InventoryCard history button', () => {
  it('should open the stock history of an item on a small screen', async () => {
    const onViewHistory = vi.fn();
    renderWithIntl(
      <InventoryCard
        item={item()}
        canEdit
        onEdit={() => {}}
        onToggle={() => {}}
        onEnterStock={() => {}}
        onAdjustStock={() => {}}
        onViewLots={() => {}}
        onViewHistory={onViewHistory}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'View history' }));

    expect(onViewHistory).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sku-1' }),
    );
  });
});

describe('InventoryCard reorder level', () => {
  it('should label a manual reorder level as set manually', () => {
    renderWithIntl(
      <InventoryCard
        item={item({ reorderLevel: 40 })}
        canEdit={false}
        onEdit={() => {}}
        onToggle={() => {}}
        onEnterStock={() => {}}
        onAdjustStock={() => {}}
        onViewLots={() => {}}
        onViewHistory={() => {}}
      />,
    );

    expect(screen.getByText('Set manually')).toBeInTheDocument();
  });
});

describe('InventoryCard expiring lot', () => {
  it('should mark the card red when the item has an expiring lot', () => {
    const { container } = renderWithIntl(
      <InventoryCard
        item={item({ hasExpiringLot: true })}
        canEdit={false}
        onEdit={() => {}}
        onToggle={() => {}}
        onEnterStock={() => {}}
        onAdjustStock={() => {}}
        onViewLots={() => {}}
        onViewHistory={() => {}}
      />,
    );

    expect(container.firstChild).toHaveClass('bg-error-soft');
  });
});
