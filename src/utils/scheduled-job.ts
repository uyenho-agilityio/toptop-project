import { REFRESH_JOB_PATH } from '@/constants';

// The request the hourly Cron Trigger sends to the token refresh job (T-31A, spec
// Q-CON-2). The job's own route checks the bearer secret, so the Worker calls it
// like any caller. Returns null when no job secret is set: the route does not exist.
export const refreshJobRequest = (
  baseUrl: string,
  secret: string | undefined,
): Request | null => {
  if (secret === undefined) return null;
  return new Request(new URL(REFRESH_JOB_PATH, baseUrl), {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}` },
  });
};
