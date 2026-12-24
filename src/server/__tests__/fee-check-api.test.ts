// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getFeeCheckRoute } from '../fee-check-api';

// The fee check route refuses a bad period before any database or environment access, so no
// database is set up here. The Admin refusal and the flagged rows are covered by the server tests.

const feeCheckUrl = (query: string) =>
  new URL(`https://toptop.example/api/fee-check?${query}`);

describe('getFeeCheckRoute', () => {
  it('should answer 400 when the period has no to date', async () => {
    const response = await getFeeCheckRoute(
      'user-a',
      feeCheckUrl('from=2026-11-10'),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 400 when the period is a day that does not exist', async () => {
    const response = await getFeeCheckRoute(
      'user-a',
      feeCheckUrl('from=2026-13-45&to=2026-11-16'),
    );

    expect(response.status).toBe(400);
  });
});
