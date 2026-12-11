import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePurchasePayments } from '../usePurchasePayments';

// The hook calls the payment API through fetch; the network is the only thing stubbed.
const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000003';
const PAYMENT_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000005';

const payment = {
  amount: 300000,
  paidOn: '2026-12-05',
  source: 'cash' as const,
  note: null,
};

const recordView = { id: RECORD_ID, amountOwed: 500000 };

describe('usePurchasePayments', () => {
  it('should record a payment and return the saved record', async () => {
    mockFetch(Response.json(recordView, { status: 201 }));
    const { result } = renderHook(() => usePurchasePayments());

    let saved: unknown = null;
    await act(async () => {
      saved = await result.current.recordPayment(RECORD_ID, payment);
    });

    expect(saved).toEqual(recordView);
    expect(result.current.isFailed).toBe(false);
  });

  it('should show a failure and return null when the payment is refused', async () => {
    mockFetch(Response.json({ error: 'Too much' }, { status: 409 }));
    const { result } = renderHook(() => usePurchasePayments());

    let saved: unknown = recordView;
    await act(async () => {
      saved = await result.current.recordPayment(RECORD_ID, payment);
    });

    expect(saved).toBeNull();
    expect(result.current.isFailed).toBe(true);
  });

  it('should cancel a payment with its reason', async () => {
    const fetchMock = mockFetch(Response.json(recordView));
    const { result } = renderHook(() => usePurchasePayments());

    await act(async () => {
      await result.current.cancelPayment(RECORD_ID, PAYMENT_ID, {
        reason: 'Wrong amount',
      });
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `/api/purchase-records/${RECORD_ID}/payments/${PAYMENT_ID}/cancel`,
    );
    expect(JSON.parse(init.body)).toEqual({ reason: 'Wrong amount' });
  });
});
