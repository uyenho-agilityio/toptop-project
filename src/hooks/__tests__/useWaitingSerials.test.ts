import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWaitingSerials } from '../useWaitingSerials';

// The hook calls the waiting-list and assign APIs through fetch; the network is the only thing
// stubbed.
afterEach(() => {
  vi.unstubAllGlobals();
});

const ORDER_LINE_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000040';
const SKU_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000041';

const waitingLine = {
  orderLineId: ORDER_LINE_ID,
  skuId: SKU_ID,
  orderNumber: 'ORD-1001',
  productName: 'Dien thoai A',
  skuCode: 'PHONE-A',
  unassigned: 2,
};

describe('useWaitingSerials', () => {
  it('should load the order lines still missing serials and their units (T-136)', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(Response.json({ lines: [waitingLine], units: 2 })),
    );

    const { result } = renderHook(() => useWaitingSerials());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.lines).toEqual([waitingLine]);
    expect(result.current.units).toBe(2);
  });

  it('should post the serials and reload the list after a successful assign', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ lines: [waitingLine], units: 2 }))
      .mockResolvedValueOnce(Response.json({ id: ORDER_LINE_ID, assigned: 1 }))
      .mockResolvedValueOnce(Response.json({ lines: [], units: 0 }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useWaitingSerials());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let saved = false;
    await act(async () => {
      saved = await result.current.assign(ORDER_LINE_ID, SKU_ID, [
        '860000000001',
      ]);
    });

    expect(saved).toBe(true);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`/api/order-lines/${ORDER_LINE_ID}/serials`);
    expect(JSON.parse(init.body)).toEqual({
      skuId: SKU_ID,
      serials: ['860000000001'],
    });
    expect(result.current.lines).toEqual([]);
  });

  it('should report a failed save and keep the list when the server refuses it', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ lines: [waitingLine], units: 2 }),
        )
        .mockResolvedValueOnce(
          Response.json({ error: 'serial_not_in_stock' }, { status: 409 }),
        ),
    );
    const { result } = renderHook(() => useWaitingSerials());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let saved = true;
    await act(async () => {
      saved = await result.current.assign(ORDER_LINE_ID, SKU_ID, [
        '860000000001',
      ]);
    });

    expect(saved).toBe(false);
    expect(result.current.saveFailed).toBe(true);
    expect(result.current.lines).toEqual([waitingLine]);
  });
});
