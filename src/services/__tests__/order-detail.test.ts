import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOrderDetail } from '../order-detail';

// Client call to the order detail route (T-55). The panel reads one order by its id.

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

describe('getOrderDetail', () => {
  it('should read the order from the order route by its id', async () => {
    const fetchMock = mockFetch({
      orderId: 'order-1',
      platformOrderId: 'FAKE-SVC-1',
    });

    const detail = await getOrderDetail('order-1');

    expect(detail).toEqual({
      orderId: 'order-1',
      platformOrderId: 'FAKE-SVC-1',
    });
    expect(fetchMock.mock.calls[0][0]).toContain('/api/orders/order-1');
  });
});
