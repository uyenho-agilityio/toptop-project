// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { accountStatusRoute, businessStatusRoute } from '../status-api';

// These routes refuse before any database or environment access, so no
// database is set up here. The changes themselves are covered by status.test.ts.

const jsonRequest = (body: unknown) =>
  new Request('https://toptop.example/api/system/accounts/user-a/status', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('accountStatusRoute', () => {
  it('should answer 403 for an account that is not the System Admin', async () => {
    const response = await accountStatusRoute(
      'user-a',
      false,
      'user-b',
      jsonRequest({ status: 'suspended' }),
    );

    expect(response.status).toBe(403);
  });

  it('should answer 400 for a status other than active or suspended', async () => {
    const response = await accountStatusRoute(
      'user-sys',
      true,
      'user-a',
      jsonRequest({ status: 'deleted' }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Status must be active or suspended',
    });
  });

  it('should answer 400 for a body that is not JSON', async () => {
    const response = await accountStatusRoute(
      'user-sys',
      true,
      'user-a',
      new Request('https://toptop.example/api/system/accounts/user-a/status', {
        method: 'PATCH',
        body: 'not json',
      }),
    );

    expect(response.status).toBe(400);
  });
});

describe('businessStatusRoute', () => {
  it('should answer 403 for an account that is not the System Admin', async () => {
    const response = await businessStatusRoute(
      'user-a',
      false,
      'biz-a',
      new Request('https://toptop.example/api/system/businesses/biz-a/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'suspended' }),
      }),
    );

    expect(response.status).toBe(403);
  });

  it('should answer 403 for the Admin of Business A who targets Business B', async () => {
    const response = await businessStatusRoute(
      'user-a',
      false,
      'biz-b',
      new Request('https://toptop.example/api/system/businesses/biz-b/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'suspended' }),
      }),
    );

    expect(response.status).toBe(403);
  });

  it('should answer 400 for a System Admin with an unknown status', async () => {
    const response = await businessStatusRoute(
      'user-sys',
      true,
      'biz-a',
      new Request('https://toptop.example/api/system/businesses/biz-a/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'lost' }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
