import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItemView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryItemDialog } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const savedItem: InventoryItemView = {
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
  trackingMode: 'quantity',
  optionNames: [],
  optionValues: [],
  purchaseUnit: null,
  leadTimeDays: null,
  safetyStock: 0,
};

type DialogProps = ComponentProps<typeof InventoryItemDialog>;

const renderDialog = (overrides: Partial<DialogProps> = {}) => {
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  renderWithIntl(
    <InventoryItemDialog
      isOpen
      item={null}
      categories={[{ id: 'category-1', name: 'Ao' }]}
      onSaved={onSaved}
      onOpenChange={onOpenChange}
      {...overrides}
    />,
  );
  return { onSaved, onOpenChange };
};

describe('InventoryItemDialog', () => {
  it('should ask for a name and a unit, and send nothing when they are blank', async () => {
    const fetchMock = mockFetch(Response.json(savedItem, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Add item' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a name and a unit.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should refuse a selling price that is not an amount', async () => {
    const fetchMock = mockFetch(Response.json(savedItem, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Ao so mi');
    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.type(screen.getByLabelText('Selling price (VND)'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Add item' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter the selling price as whole VND, or leave it empty.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should post a new item with the code and the category left empty for the server', async () => {
    const fetchMock = mockFetch(Response.json(savedItem, { status: 201 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Ao so mi');
    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.click(screen.getByRole('button', { name: 'Add item' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/inventory-items');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Ao so mi',
      unit: 'cai',
      category: '',
      code: '',
      sellingPrice: null,
      trackingMode: 'quantity',
      optionNames: [],
      optionValues: [],
      purchaseUnit: null,
      leadTimeDays: null,
      safetyStock: 0,
      reorderLevel: null,
    });
  });

  it('should show the code already used when the server refuses it (409)', async () => {
    mockFetch(new Response('{}', { status: 409 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Ao so mi');
    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.type(screen.getByLabelText('SKU code'), 'AO-01');
    await user.click(screen.getByRole('button', { name: 'Add item' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This SKU code is already used in this Business.',
    );
  });

  it('should send only the fields the Admin changed when an item is edited', async () => {
    const fetchMock = mockFetch(Response.json(savedItem));
    const user = userEvent.setup();
    const { onSaved } = renderDialog({ item: savedItem });

    expect(screen.getByLabelText('Name')).toHaveValue('Ao so mi');
    await user.clear(screen.getByLabelText('Unit'));
    await user.type(screen.getByLabelText('Unit'), 'bo');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/inventory-items/sku-1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ unit: 'bo' });
  });

  it('should offer the status choice when an existing item is edited', () => {
    renderDialog({ item: savedItem });

    expect(screen.getByLabelText('Status')).toBeInTheDocument();
  });

  it('should keep the purchase unit in the main form and the configuration in its own dialog', async () => {
    const user = userEvent.setup();
    renderDialog();

    expect(screen.getByLabelText('Purchase unit')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tracking mode')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Configuration' }));

    expect(await screen.findByLabelText('Tracking mode')).toBeInTheDocument();
    expect(screen.getByLabelText('Variant name 1')).toBeInTheDocument();
  });

  it('should default the tracking mode to quantity only and offer lot and serial', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Configuration' }));

    const trigger = screen.getByLabelText('Tracking mode');
    expect(trigger).toHaveTextContent('Quantity only');

    await user.click(trigger);
    expect(
      await screen.findByRole('option', { name: 'Lot and expiry' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Serial number' }),
    ).toBeInTheDocument();
  });

  it('should send the tracking mode, variant names and purchase unit when adding an item', async () => {
    const fetchMock = mockFetch(Response.json(savedItem, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Ao so mi');
    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.type(screen.getByLabelText('Purchase unit'), 'Box');
    await user.type(screen.getByLabelText('Conversion factor'), '12');
    await user.click(screen.getByRole('button', { name: 'Configuration' }));
    await user.type(screen.getByLabelText('Variant name 1'), 'Size');
    await user.type(screen.getByLabelText('Variant value 1'), 'M');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Add item' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body).toMatchObject({
      trackingMode: 'quantity',
      optionNames: ['Size'],
      optionValues: ['M'],
      purchaseUnit: { name: 'Box', factor: 12 },
      safetyStock: 0,
    });
  });

  it('should refuse a purchase unit that has a name but no whole conversion factor', async () => {
    const fetchMock = mockFetch(Response.json(savedItem, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Ao so mi');
    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.type(screen.getByLabelText('Purchase unit'), 'Box');
    await user.click(screen.getByRole('button', { name: 'Add item' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter the conversion factor as a whole number, or leave the purchase unit empty.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should mark the name and the unit as required on add and on edit', () => {
    renderDialog();
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-required',
      'true',
    );
    expect(screen.getByLabelText('Unit')).toHaveAttribute(
      'aria-required',
      'true',
    );
    cleanup();

    renderDialog({ item: savedItem });
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-required',
      'true',
    );
    expect(screen.getByLabelText('Unit')).toHaveAttribute(
      'aria-required',
      'true',
    );
  });

  it('should show a red asterisk after the required labels', () => {
    renderDialog();

    expect(screen.getByText('Name').parentElement).toHaveTextContent('Name*');
    expect(screen.getByText('Unit').parentElement).toHaveTextContent('Unit*');
  });

  it('should say why the variant names cannot change when the server refuses it (409)', async () => {
    mockFetch(
      Response.json(
        { error: 'The product has other items', reason: 'option_names_in_use' },
        { status: 409 },
      ),
    );
    const user = userEvent.setup();
    renderDialog({ item: savedItem });

    await user.click(screen.getByRole('button', { name: 'Configuration' }));
    await user.type(screen.getByLabelText('Variant name 1'), 'Size');
    await user.type(screen.getByLabelText('Variant value 1'), 'M');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The product has other items, so its variant names cannot change in number.',
    );
  });

  it('should warn before deactivating an item a platform link uses, and deactivate it once the Admin confirms', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { error: 'This item is in a platform link', reason: 'item-in-link' },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({ ...savedItem, status: 'inactive' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const { onSaved } = renderDialog({ item: savedItem });

    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(screen.getByRole('option', { name: 'Inactive' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This item is in a platform link. Deactivating it changes the link for new orders.',
    );
    await user.click(screen.getByRole('button', { name: 'Deactivate anyway' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[1];
    expect(JSON.parse(init.body)).toEqual({
      status: 'inactive',
      confirmLinkedDeactivation: true,
    });
  });
});
