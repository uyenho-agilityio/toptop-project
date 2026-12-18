import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  listStockMovements,
  postStockMovement,
  reverseStockMovement,
} from '../stock-movements';

// Client calls to the stock movement API (T-72). The figure and the rules are worked out
// on the server; these calls only send the input and read the answer.

const mockFetch = (body: unknown) => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const line = {
  id: 'move-1',
  skuId: 'sku-1',
  movementType: 'receipt',
  unitCost: 100_000,
  quantity: 5,
  reasonCode: 'supplier_short',
  note: null,
  effectiveDate: '2026-12-01',
  reversesMovementId: null,
  createdBy: 'user-a',
  createdAt: '2026-12-01T03:00:00.000Z',
};

describe('listStockMovements', () => {
  it('should read the stock figure and the history of one item', async () => {
    const fetchMock = mockFetch({
      shown: 5,
      beyondStock: 0,
      movements: [line],
    });

    const page = await listStockMovements('sku-1');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/stock-movements?skuId=sku-1');
    expect(page.shown).toBe(5);
    expect(page.beyondStock).toBe(0);
    expect(page.movements[0].movementType).toBe('receipt');
  });
});

describe('postStockMovement', () => {
  it('should post a manual movement to the API', async () => {
    const fetchMock = mockFetch(line);
    const input = {
      skuId: 'sku-1',
      movementType: 'receipt' as const,
      quantity: 5,
      reasonCode: 'supplier_short' as const,
      effectiveDate: '2026-12-01',
    };

    const saved = await postStockMovement(input);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/stock-movements');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(input);
    expect(saved.id).toBe('move-1');
  });
});

describe('reverseStockMovement', () => {
  it('should post the reversal of one line with its reason', async () => {
    const fetchMock = mockFetch({ ...line, id: 'move-2', quantity: -5 });

    const reversal = await reverseStockMovement('move-1', {
      reasonCode: 'other',
      note: 'Wrong item',
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/stock-movements/move-1/reverse',
    );
    expect(reversal.quantity).toBe(-5);
  });
});
