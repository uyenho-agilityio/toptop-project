import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItemView, StockLotView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ItemLotsDialog } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const item = (overrides: Partial<InventoryItemView> = {}): InventoryItemView =>
  ({
    id: 'sku-1',
    name: 'Ao so mi',
    trackingMode: 'lot',
    ...overrides,
  }) as InventoryItemView;

const lot = (overrides: Partial<StockLotView>): StockLotView => ({
  id: 'lot-1',
  lotCode: 'LOT-A',
  expiresOn: '2027-06-30',
  manufacturedOn: null,
  quantity: 5,
  ...overrides,
});

// Answers the lot route with `lots` and the window route with a 30-day window.
const mockApi = (lots: StockLotView[]) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/lots')) return Response.json(lots);
      return Response.json({ warnDays: 30 });
    }),
  );

describe('ItemLotsDialog', () => {
  it('should show the item name and its lots with quantities and expiry dates', async () => {
    mockApi([lot({ lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 5 })]);

    renderWithIntl(
      <ItemLotsDialog isOpen item={item()} onOpenChange={() => {}} />,
    );

    expect(await screen.findByText('LOT-A')).toBeInTheDocument();
    expect(screen.getByText('2027-06-30')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Ao so mi')).toBeInTheDocument();
  });

  it('should show nothing while it is closed', () => {
    mockApi([]);

    renderWithIntl(
      <ItemLotsDialog isOpen={false} item={item()} onOpenChange={() => {}} />,
    );

    expect(screen.queryByText('Ao so mi')).toBeNull();
  });
});
