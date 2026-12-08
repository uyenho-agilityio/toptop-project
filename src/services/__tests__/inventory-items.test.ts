import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { createInventoryItem, updateInventoryItem } from '../inventory-items';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const itemView = {
  id: 'sku-1',
  productId: 'product-1',
  name: 'Ao so mi',
  variant: null,
  code: 'AO-01',
  categoryId: null,
  categoryName: null,
  unit: 'cai',
  sellingPrice: 150000,
  mainSupplierName: null,
  stock: null,
  reorderLevel: null,
  status: 'active',
  openingStockEntered: false,
};

describe('createInventoryItem', () => {
  it('should post the item to the inventory API and return the saved row', async () => {
    const fetchMock = mockFetch(Response.json(itemView, { status: 201 }));
    const input = {
      name: 'Ao so mi',
      unit: 'cai',
      category: '',
      code: 'AO-01',
      sellingPrice: 150000,
    };

    await expect(createInventoryItem(input)).resolves.toEqual(itemView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/inventory-items');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(input);
  });

  it('should fail with the HTTP status when the API refuses (409 for a code in use)', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(
      createInventoryItem({
        name: 'Ao',
        unit: 'cai',
        category: '',
        code: 'AO-01',
        sellingPrice: null,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('updateInventoryItem', () => {
  it('should patch only the changed fields of one item', async () => {
    const fetchMock = mockFetch(
      Response.json({ ...itemView, status: 'inactive' }),
    );

    await updateInventoryItem('sku-1', { status: 'inactive' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/inventory-items/sku-1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ status: 'inactive' });
  });

  it('should throw an HttpError when the API refuses the change', async () => {
    mockFetch(new Response('{}', { status: 403 }));

    await expect(
      updateInventoryItem('sku-1', { status: 'inactive' }),
    ).rejects.toBeInstanceOf(HttpError);
  });
});
