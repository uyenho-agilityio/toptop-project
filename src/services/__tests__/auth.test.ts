import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { signInWithGoogle, signOut } from '../auth';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('signInWithGoogle', () => {
  it('should ask the auth API for a Google sign-in and return its URL', async () => {
    const fetchMock = mockFetch(
      Response.json({
        url: 'https://accounts.google.com/o/oauth2/auth?x=1',
        redirect: true,
      }),
    );

    await expect(
      signInWithGoogle({ callbackURL: '/en', errorCallbackURL: '/en/sign-in' }),
    ).resolves.toBe('https://accounts.google.com/o/oauth2/auth?x=1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/sign-in/social');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      provider: 'google',
      callbackURL: '/en',
      errorCallbackURL: '/en/sign-in',
    });
  });

  it('should fail with the HTTP status when the API refuses (429 over the limit)', async () => {
    mockFetch(new Response('{}', { status: 429 }));

    await expect(
      signInWithGoogle({ callbackURL: '/en', errorCallbackURL: '/en/sign-in' }),
    ).rejects.toMatchObject({ status: 429 } satisfies Partial<HttpError>);
  });
});

describe('signOut', () => {
  it('should post to the sign-out endpoint', async () => {
    const fetchMock = mockFetch(Response.json({ success: true }));

    await signOut();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/sign-out');
    expect(init.method).toBe('POST');
  });
});
