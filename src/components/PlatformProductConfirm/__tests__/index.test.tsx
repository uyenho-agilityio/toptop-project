import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlatformListingRow } from '@/types';
import { renderWithIntl } from '../../__tests__/intl';
import { PlatformProductConfirm } from '..';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pending: PlatformListingRow = {
  id: 'listing-1',
  platformSkuId: 'PLATFORM-41',
  name: 'Vay hoa',
  variation: 'Do',
  status: 'pending',
  items: [{ code: 'DRAFT-41', quantity: 1 }],
  referenceStock: null,
  appStock: null,
  suggestedCombo: null,
};

const items = [
  { id: 'sku-1', code: 'AO-01', name: 'Ao so mi' },
  { id: 'sku-2', code: 'QJ-01', name: 'Quan jean' },
];

const mockFetch = () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderConfirm = (onSaved = vi.fn()) => {
  renderWithIntl(
    <PlatformProductConfirm
      isOpen
      row={pending}
      items={items}
      onOpenChange={vi.fn()}
      onSaved={onSaved}
    />,
  );
  return onSaved;
};

describe('PlatformProductConfirm', () => {
  it('should confirm a single item with the unit the Admin enters', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    const onSaved = renderConfirm();

    await user.type(screen.getByLabelText('Unit'), 'cai');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/listings/confirm');
    expect(JSON.parse(init.body)).toEqual({
      action: 'single',
      listingIds: ['listing-1'],
      components: [],
      unit: 'cai',
    });
  });

  it('should send the chosen items and quantities for a combo', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    const onSaved = renderConfirm();

    await user.click(screen.getByRole('combobox', { name: 'Action' }));
    await user.click(screen.getByRole('option', { name: 'Combo' }));
    await user.click(screen.getByRole('combobox', { name: 'Item 1' }));
    await user.click(screen.getByRole('option', { name: 'AO-01' }));
    await user.clear(screen.getByLabelText('Quantity 1'));
    await user.type(screen.getByLabelText('Quantity 1'), '2');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      action: 'combo',
      listingIds: ['listing-1'],
      components: [{ skuId: 'sku-1', quantity: 2 }],
    });
  });

  it('should open a suggested combo with its base item and quantity filled in', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    renderWithIntl(
      <PlatformProductConfirm
        isOpen
        row={{
          ...pending,
          name: 'Combo 2 Vay hoa',
          suggestedCombo: { code: 'AO-01', quantity: 2 },
        }}
        items={items}
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Quantity 1')).toHaveValue(2);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      action: 'combo',
      listingIds: ['listing-1'],
      components: [{ skuId: 'sku-1', quantity: 2 }],
    });
  });
});
