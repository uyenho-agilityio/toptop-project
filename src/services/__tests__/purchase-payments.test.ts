import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CancelPaymentInput, RecordPaymentInput } from '@/schemas';
import {
  cancelPurchaseRecordPayment,
  recordPurchasePayment,
} from '../purchase-payments';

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

const payment: RecordPaymentInput = {
  amount: 300000,
  paidOn: '2026-12-05',
  source: 'cash',
  note: null,
};

const recordView = { id: RECORD_ID, number: 'PO-0001', amountOwed: 500000 };

describe('recordPurchasePayment', () => {
  it('should post the payment to the record and return the updated record', async () => {
    const fetchMock = mockFetch(Response.json(recordView, { status: 201 }));

    await expect(recordPurchasePayment(RECORD_ID, payment)).resolves.toEqual(
      recordView,
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${RECORD_ID}/payments`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(payment);
  });
});

describe('cancelPurchaseRecordPayment', () => {
  it('should post the reason to the payment cancel route', async () => {
    const reason: CancelPaymentInput = { reason: 'Wrong amount' };
    const fetchMock = mockFetch(Response.json(recordView));

    await expect(
      cancelPurchaseRecordPayment(RECORD_ID, PAYMENT_ID, reason),
    ).resolves.toEqual(recordView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `/api/purchase-records/${RECORD_ID}/payments/${PAYMENT_ID}/cancel`,
    );
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(reason);
  });
});
