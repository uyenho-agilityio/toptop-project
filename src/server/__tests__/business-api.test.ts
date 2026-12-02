// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createBusinessRoute } from '../business-api';

// These routes refuse before any database or environment access, so no
// database is set up here. The 201 path is covered by the service tests.

const jsonRequest = (body: unknown) =>
  new Request('https://toptop.example/api/system/businesses', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('createBusinessRoute', () => {
  it('should answer 403 and create nothing for an account that is not the System Admin', async () => {
    const response = await createBusinessRoute(
      'user-a',
      false,
      jsonRequest({ name: 'Lan Shop', adminEmail: 'lan@example.com' }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'Only the System Admin can create a Business',
    });
  });

  it('should answer 400 for a System Admin with an empty name', async () => {
    const response = await createBusinessRoute(
      'user-sys',
      true,
      jsonRequest({ name: '   ', adminEmail: 'lan@example.com' }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Enter a Business name and a valid email for its Admin',
    });
  });

  it('should answer 400 for a System Admin with an invalid admin email', async () => {
    const response = await createBusinessRoute(
      'user-sys',
      true,
      jsonRequest({ name: 'Lan Shop', adminEmail: 'not-an-email' }),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 400 for a System Admin whose body is not JSON', async () => {
    const response = await createBusinessRoute(
      'user-sys',
      true,
      new Request('https://toptop.example/api/system/businesses', {
        method: 'POST',
        body: 'not json',
      }),
    );

    expect(response.status).toBe(400);
  });
});
