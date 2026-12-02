import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { listMembers, removeMember } from '../members';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const memberView = {
  id: 'member-1',
  name: 'Minh Tran',
  email: 'minh@example.com',
  role: 'user',
  modules: ['sales'],
};

describe('listMembers', () => {
  it('should read the member list of the Business from the members API', async () => {
    const fetchMock = mockFetch(Response.json({ members: [memberView] }));

    await expect(listMembers()).resolves.toEqual([memberView]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/members');
    expect(init.method).toBe('GET');
  });

  it('should fail with the HTTP status when the API refuses (403 for a User)', async () => {
    mockFetch(new Response('{}', { status: 403 }));

    await expect(listMembers()).rejects.toBeInstanceOf(HttpError);
  });
});

describe('removeMember', () => {
  it('should delete the member through the members API', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));

    await removeMember('member-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/members/member-1');
    expect(init.method).toBe('DELETE');
  });

  it('should fail with the HTTP status when the API refuses (409 for an Admin)', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(removeMember('member-1')).rejects.toMatchObject({
      status: 409,
    });
  });
});
