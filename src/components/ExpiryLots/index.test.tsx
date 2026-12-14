import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StockLotView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ExpiryLots } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const lot = (overrides: Partial<StockLotView>): StockLotView => ({
  id: 'lot-1',
  lotCode: 'LOT-A',
  expiresOn: '2027-06-30',
  manufacturedOn: null,
  quantity: 5,
  ...overrides,
});

// Answers the lot route with `lots` and the window route with a 30-day window.
const mockApi = (lots: StockLotView[]) => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/lots')) return Response.json(lots);
    return Response.json({ warnDays: 30 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('ExpiryLots', () => {
  it('should show each lot with its code, expiry date and quantity', async () => {
    mockApi([lot({ lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 5 })]);

    renderWithIntl(<ExpiryLots skuId="sku-1" today="2026-12-11" />);

    expect(await screen.findByText('LOT-A')).toBeInTheDocument();
    expect(screen.getByText('2027-06-30')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('should mark a lot that expired before today as expired', async () => {
    mockApi([
      lot({ lotCode: 'LOT-OLD', expiresOn: '2026-12-10', quantity: 0 }),
    ]);

    renderWithIntl(<ExpiryLots skuId="sku-1" today="2026-12-11" />);

    expect(await screen.findByText('Expired')).toBeInTheDocument();
  });

  it('should mark a lot expiring within the warning window as expiring soon', async () => {
    mockApi([
      lot({ lotCode: 'LOT-SOON', expiresOn: '2027-01-05', quantity: 2 }),
    ]);

    renderWithIntl(<ExpiryLots skuId="sku-1" today="2026-12-11" />);

    expect(await screen.findByText('Expires soon')).toBeInTheDocument();
  });

  it('should say so when the item has no lots', async () => {
    mockApi([]);

    renderWithIntl(<ExpiryLots skuId="sku-1" today="2026-12-11" />);

    await waitFor(() =>
      expect(screen.getByText('No lots yet')).toBeInTheDocument(),
    );
  });
});
