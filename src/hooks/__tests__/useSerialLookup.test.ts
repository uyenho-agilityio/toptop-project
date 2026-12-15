import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSerialLookup } from '../useSerialLookup';

// The hook calls the lookup API through fetch; the network is the only thing stubbed.
const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useSerialLookup', () => {
  it('should return the unit found for the serial (T-136)', async () => {
    mockFetch(Response.json({ serial: '860000000001', status: 'sold' }));
    const { result } = renderHook(() => useSerialLookup());

    await act(async () => {
      await result.current.lookup('860000000001');
    });

    expect(result.current.result).toEqual({
      serial: '860000000001',
      status: 'sold',
    });
    expect(result.current.notFound).toBe(false);
    expect(result.current.isFailed).toBe(false);
  });

  it('should report not found when the Business holds no such serial', async () => {
    mockFetch(
      Response.json(
        { error: 'Serial not found in this Business' },
        { status: 404 },
      ),
    );
    const { result } = renderHook(() => useSerialLookup());

    await act(async () => {
      await result.current.lookup('999');
    });

    expect(result.current.result).toBeNull();
    expect(result.current.notFound).toBe(true);
  });

  it('should report a failure when the lookup cannot be sent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { result } = renderHook(() => useSerialLookup());

    await act(async () => {
      await result.current.lookup('860000000001');
    });

    expect(result.current.isFailed).toBe(true);
    expect(result.current.result).toBeNull();
  });
});
