import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePayables } from '../usePayables';

// The hook reads the payables figures through fetch; the network is the only thing stubbed.
const mockFetch = (response: Response) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const figures = {
  owed: { amount: 500000, count: 1 },
  dueSoon: { amount: 30000, count: 1 },
  overdue: { amount: 20000, count: 1 },
};

describe('usePayables', () => {
  it('should load the figures for a User with the Suppliers permission', async () => {
    mockFetch(Response.json(figures));

    const { result } = renderHook(() => usePayables());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.figures).toEqual(figures);
    expect(result.current.isDenied).toBe(false);
  });

  it('should report no access and no figures when the server refuses', async () => {
    mockFetch(Response.json({ error: 'No access' }, { status: 403 }));

    const { result } = renderHook(() => usePayables());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.figures).toBeNull();
    expect(result.current.isDenied).toBe(true);
  });
});
