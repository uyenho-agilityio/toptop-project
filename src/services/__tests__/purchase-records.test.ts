import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CreatePurchaseRecordInput } from '@/schemas';
import {
  cancelPurchaseRecord,
  createPurchaseRecord,
  receivePurchaseRecord,
  updatePurchaseRecord,
} from '../purchase-records';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000003';
const SUPPLIER_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000001';
const ITEM_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000004';

const input: CreatePurchaseRecordInput = {
  supplierId: SUPPLIER_ID,
  orderDate: '2026-12-01',
  dueDate: null,
  depositAmount: 0,
  lines: [{ skuId: ITEM_ID, quantity: 2, unitKind: 'stock', unitPrice: 25000 }],
};

const recordView = {
  id: RECORD_ID,
  number: 'PO-0001',
  status: 'waiting',
  total: 50000,
};

describe('createPurchaseRecord', () => {
  it('should post the record to the purchase record API and return the saved record', async () => {
    const fetchMock = mockFetch(Response.json(recordView, { status: 201 }));

    await expect(createPurchaseRecord(input)).resolves.toEqual(recordView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/purchase-records');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(input);
  });
});

describe('updatePurchaseRecord', () => {
  it('should patch the record by its id', async () => {
    const fetchMock = mockFetch(Response.json(recordView));

    await expect(updatePurchaseRecord(RECORD_ID, input)).resolves.toEqual(
      recordView,
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${RECORD_ID}`);
    expect(init.method).toBe('PATCH');
  });
});

describe('cancelPurchaseRecord', () => {
  it('should post to the cancel route of the record', async () => {
    const fetchMock = mockFetch(
      Response.json({ ...recordView, status: 'cancelled' }),
    );

    await expect(cancelPurchaseRecord(RECORD_ID)).resolves.toMatchObject({
      status: 'cancelled',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${RECORD_ID}/cancel`);
    expect(init.method).toBe('POST');
  });
});

describe('receivePurchaseRecord', () => {
  it('should post the received lines to the receive route of the record (T-79)', async () => {
    const recordId = '7c1f5f0e-1d2a-4b8c-9e3f-000000000010';
    const lineId = '7c1f5f0e-1d2a-4b8c-9e3f-000000000011';
    const fetchMock = mockFetch(Response.json({ id: recordId }));
    const input = {
      lines: [
        {
          lineId,
          receivedQuantity: 5,
          lotCode: null,
          expiryDate: null,
          serials: [],
        },
      ],
    };

    await receivePurchaseRecord(recordId, input);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${recordId}/receive`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(input);
  });
});
