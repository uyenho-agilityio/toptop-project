import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { getMemberAccess, setMemberAccess } from '../access';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const accessView = {
  memberId: 'member-1',
  role: 'user',
  modules: ['sales', 'reports'],
};

describe('getMemberAccess', () => {
  it('should read the modules of a member from the access API', async () => {
    const fetchMock = mockFetch(Response.json(accessView));

    await expect(getMemberAccess('member-1')).resolves.toEqual(accessView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/members/member-1/access');
    expect(init.method).toBe('GET');
  });

  it('should fail with the HTTP status when the API refuses (403 for a User)', async () => {
    mockFetch(new Response('{}', { status: 403 }));

    await expect(getMemberAccess('member-1')).rejects.toMatchObject({
      status: 403,
    });
    await expect(getMemberAccess('member-1')).rejects.toBeInstanceOf(HttpError);
  });
});

describe('setMemberAccess', () => {
  it('should put the module and level to the access API and return the new modules', async () => {
    const updated = { ...accessView, modules: ['sales'] };
    const fetchMock = mockFetch(Response.json(updated));

    await expect(
      setMemberAccess('member-1', { module: 'reports', level: 'none' }),
    ).resolves.toEqual(updated);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/members/member-1/access');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      module: 'reports',
      level: 'none',
    });
  });

  it('should fail with the HTTP status when the API refuses (409 for an Admin)', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(
      setMemberAccess('member-1', { module: 'sales', level: 'view' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
