import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePurchaseReceive } from '../usePurchaseReceive';

// The hook calls the receive API through fetch; the network is the only thing stubbed.
const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000030';
const LINE_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000031';

const input = {
  lines: [
    {
      lineId: LINE_ID,
      receivedQuantity: 5,
      lotCode: null,
      expiryDate: null,
      serials: [],
    },
  ],
};

describe('usePurchaseReceive', () => {
  it('should confirm the receipt and return the saved record (T-79)', async () => {
    mockFetch(Response.json({ id: RECORD_ID, status: 'received' }));
    const { result } = renderHook(() => usePurchaseReceive());

    let saved: unknown = null;
    await act(async () => {
      saved = await result.current.receiveRecord(RECORD_ID, input);
    });

    expect(saved).toEqual({ id: RECORD_ID, status: 'received' });
    expect(result.current.isFailed).toBe(false);
  });

  it('should show a failure and return null when the receipt is refused', async () => {
    mockFetch(Response.json({ error: 'Not waiting' }, { status: 409 }));
    const { result } = renderHook(() => usePurchaseReceive());

    let saved: unknown = { id: RECORD_ID };
    await act(async () => {
      saved = await result.current.receiveRecord(RECORD_ID, input);
    });

    expect(saved).toBeNull();
    expect(result.current.isFailed).toBe(true);
  });
});
