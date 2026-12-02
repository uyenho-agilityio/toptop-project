import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { signInAsSampleAccount } from '../devAccounts';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('signInAsSampleAccount', () => {
  it('should ask the dev sign-in endpoint for the sample account email', async () => {
    const fetchMock = mockFetch(Response.json({ ok: true }));

    await signInAsSampleAccount('minh@moc-mac.test');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/dev/sign-in');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'minh@moc-mac.test' });
  });

  it('should fail with the HTTP status when the picker is disabled (404)', async () => {
    mockFetch(new Response('{}', { status: 404 }));

    const failure = await signInAsSampleAccount('minh@moc-mac.test').catch(
      (cause: unknown) => cause,
    );

    expect(failure).toBeInstanceOf(HttpError);
    expect((failure as HttpError).status).toBe(404);
  });
});
