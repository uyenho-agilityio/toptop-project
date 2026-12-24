// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { markClaimRoute, saveClaimWindowRoute } from '../claim-api';

// These routes refuse a bad body before any database or environment access, so no database is
// set up here. The valid paths are covered by the service tests.

const ORDER_ID = '4b1f7c1e-2d3a-4c5b-8e9f-0a1b2c3d4e5f';

const jsonRequest = (body: unknown) =>
  new Request('https://toptop.example/api/claims/x', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const windowRequest = (body: unknown) =>
  new Request('https://toptop.example/api/claim-windows', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('markClaimRoute', () => {
  it('should answer 400 when the claimed flag is not a boolean', async () => {
    const response = await markClaimRoute(
      'user-a',
      ORDER_ID,
      jsonRequest({ claimed: 'yes' }),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 400 when the note is longer than 500 characters', async () => {
    const response = await markClaimRoute(
      'user-a',
      ORDER_ID,
      jsonRequest({ claimed: true, note: 'x'.repeat(501) }),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 404 for an order ID that is not a UUID', async () => {
    const response = await markClaimRoute(
      'user-a',
      'not-a-uuid',
      jsonRequest({ claimed: true }),
    );

    expect(response.status).toBe(404);
  });
});

describe('saveClaimWindowRoute', () => {
  it('should answer 400 for hours outside 1 to 720', async () => {
    const response = await saveClaimWindowRoute(
      'user-a',
      windowRequest({ platform: 'shopee', hours: 0 }),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 400 for an unknown platform', async () => {
    const response = await saveClaimWindowRoute(
      'user-a',
      windowRequest({ platform: 'lazada', hours: 24 }),
    );

    expect(response.status).toBe(400);
  });
});
