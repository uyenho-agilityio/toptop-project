// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  createPurchaseRecordRoute,
  receiveRecordRoute,
} from '../purchase-records-api';

// The purchase record API (T-77) answers 400 for a body the schema refuses, before it
// opens any database connection.
describe('createPurchaseRecordRoute', () => {
  it('should answer 400 for a purchase with no lines and not run the service', async () => {
    const request = new Request('http://localhost/api/purchase-records', {
      method: 'POST',
      body: JSON.stringify({
        supplierId: '10000000-0000-4000-8000-000000000001',
        orderDate: '2026-12-01',
        lines: [],
      }),
    });

    const response = await createPurchaseRecordRoute('user-admin', request);

    expect(response.status).toBe(400);
  });
});

// The receive route (T-79) answers 404 for a bad id and 400 for a body the schema refuses,
// before it opens any database connection.
describe('receiveRecordRoute', () => {
  it('should answer 400 for a body with no lines and not run the service', async () => {
    const request = new Request(
      'http://localhost/api/purchase-records/x/receive',
      {
        method: 'POST',
        body: JSON.stringify({ lines: [] }),
      },
    );

    const response = await receiveRecordRoute(
      'user-admin',
      '10000000-0000-4000-8000-000000000002',
      request,
    );

    expect(response.status).toBe(400);
  });

  it('should answer 404 for an id that is not a record and not run the service', async () => {
    const request = new Request(
      'http://localhost/api/purchase-records/x/receive',
      {
        method: 'POST',
        body: JSON.stringify({ lines: [] }),
      },
    );

    const response = await receiveRecordRoute(
      'user-admin',
      'not-an-id',
      request,
    );

    expect(response.status).toBe(404);
  });
});
