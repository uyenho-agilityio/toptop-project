import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import {
  acceptInvitation,
  createInvitation,
  listInvitations,
  revokeInvitation,
} from '../invitations';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const invitationView = {
  id: 'invite-1',
  email: 'minh@example.com',
  status: 'invited',
  expiresAt: '2026-12-08T00:00:00.000Z',
};

describe('createInvitation', () => {
  it('should post the email to the invitations API and return the link', async () => {
    const fetchMock = mockFetch(
      Response.json({
        invitation: invitationView,
        link: 'https://toptop.example/invite/tok',
      }),
    );

    await expect(createInvitation('minh@example.com')).resolves.toEqual({
      invitation: invitationView,
      link: 'https://toptop.example/invite/tok',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/invitations');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'minh@example.com' });
  });

  it('should fail with the HTTP status when the API refuses (429 over the limit)', async () => {
    mockFetch(new Response('{}', { status: 429 }));

    await expect(createInvitation('minh@example.com')).rejects.toMatchObject({
      status: 429,
    });
    await expect(createInvitation('minh@example.com')).rejects.toBeInstanceOf(
      HttpError,
    );
  });
});

describe('listInvitations', () => {
  it('should get the invitations of the Business', async () => {
    const fetchMock = mockFetch(
      Response.json({ invitations: [invitationView] }),
    );

    await expect(listInvitations()).resolves.toEqual([invitationView]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/invitations');
  });
});

describe('revokeInvitation', () => {
  it('should post to the revoke endpoint of the invitation', async () => {
    const fetchMock = mockFetch(Response.json({ invitation: invitationView }));

    await revokeInvitation('invite-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/invitations/invite-1/revoke');
    expect(init.method).toBe('POST');
  });
});

describe('acceptInvitation', () => {
  it('should post the token to the accept API and return the Business id', async () => {
    const fetchMock = mockFetch(Response.json({ businessId: 'biz-a' }));

    await expect(acceptInvitation('tok_123')).resolves.toEqual({
      businessId: 'biz-a',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/invitations/accept');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ token: 'tok_123' });
  });

  it('should fail with the HTTP status when the API refuses (404 for an unusable link)', async () => {
    mockFetch(new Response('{}', { status: 404 }));

    await expect(acceptInvitation('tok_123')).rejects.toMatchObject({
      status: 404,
    });
  });
});
