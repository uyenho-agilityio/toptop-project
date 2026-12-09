import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { createSupplier, updateSupplier } from '../suppliers';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const supplierView = {
  id: '7c1f5f0e-1d2a-4b8c-9e3f-000000000001',
  name: 'Xuong May Minh',
  contactPerson: null,
  phone: '0909123456',
  email: null,
  address: null,
  notes: null,
  leadTimeDays: 5,
  creditDays: 30,
  status: 'active',
};

describe('createSupplier', () => {
  it('should post the supplier to the supplier API and return the saved row', async () => {
    const fetchMock = mockFetch(Response.json(supplierView, { status: 201 }));
    const input = {
      name: 'Xuong May Minh',
      contactPerson: '',
      phone: '0909123456',
      email: '',
      address: '',
      notes: '',
      leadTimeDays: 5,
      creditDays: 30,
    };

    await expect(createSupplier(input)).resolves.toEqual(supplierView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/suppliers');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(input);
  });

  it('should fail with the HTTP status when the API refuses (409 for a name in use)', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(
      createSupplier({
        name: 'Xuong May Minh',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        notes: '',
        leadTimeDays: null,
        creditDays: null,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      createSupplier({
        name: 'Xuong May Minh',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        notes: '',
        leadTimeDays: null,
        creditDays: null,
      }),
    ).rejects.toBeInstanceOf(HttpError);
  });
});

describe('updateSupplier', () => {
  it('should patch only the sent fields of one supplier by id', async () => {
    const fetchMock = mockFetch(Response.json(supplierView));

    await expect(
      updateSupplier(supplierView.id, { status: 'inactive' }),
    ).resolves.toEqual(supplierView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/suppliers/${supplierView.id}`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ status: 'inactive' });
  });

  it('should encode the id in the URL', async () => {
    const fetchMock = mockFetch(Response.json(supplierView));

    await updateSupplier('a/b', { phone: '0909' });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/suppliers/a%2Fb');
  });
});
