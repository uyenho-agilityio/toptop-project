import { describe, expect, it } from 'vitest';
import { refreshJobRequest } from '../scheduled-job';

// The hourly Cron Trigger calls the token refresh job through the app's own route,
// with the job secret as a bearer token (T-31A, spec Q-CON-2).

const BASE_URL = 'https://toptop.example.com';
const SECRET = 'j'.repeat(32);

describe('refreshJobRequest', () => {
  it('should build a POST to the refresh job route with the bearer secret', () => {
    const request = refreshJobRequest(BASE_URL, SECRET);

    expect(request).not.toBeNull();
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe(
      'https://toptop.example.com/api/jobs/refresh-connections',
    );
    expect(request?.headers.get('authorization')).toBe(`Bearer ${SECRET}`);
  });

  it('should return null when the job secret is not set, because the route does not exist then', () => {
    expect(refreshJobRequest(BASE_URL, undefined)).toBeNull();
  });
});
