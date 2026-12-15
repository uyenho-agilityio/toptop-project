import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSupplierAnalysis } from '../useSupplierAnalysis';

// The hook reads the analysis through fetch; the network is the only thing stubbed.
const mockFetch = (response: Response) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const analysis = {
  range: { from: '2026-12-08', to: '2026-12-14' },
  figures: {
    purchaseValue: { amount: 1000000, count: 2 },
    incoming: { amount: 0, count: 0 },
    owed: { amount: 500000, count: 1 },
    dueSoon: { amount: 0, count: 0 },
    overdue: { amount: 0, count: 0 },
  },
};

describe('useSupplierAnalysis', () => {
  it('should load the analysis for a User with the Suppliers permission', async () => {
    mockFetch(Response.json(analysis));

    const { result } = renderHook(() => useSupplierAnalysis('?period=weekly'));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.analysis).toEqual(analysis);
    expect(result.current.isDenied).toBe(false);
  });

  it('should report no access and no figures when the server refuses', async () => {
    mockFetch(Response.json({ error: 'No access' }, { status: 403 }));

    const { result } = renderHook(() => useSupplierAnalysis(''));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.analysis).toBeNull();
    expect(result.current.isDenied).toBe(true);
  });
});
