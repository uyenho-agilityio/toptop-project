import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlatformListingRow } from '@/types';
import { renderWithIntl } from '../../__tests__/intl';
import { PlatformProducts } from '..';

const onePage = (total: number) => ({
  page: 1,
  pageSize: 15,
  pageCount: 1,
  total,
  from: total === 0 ? 0 : 1,
  to: total,
});
vi.mock('@/components/InventoryPagination', () => ({
  InventoryPagination: () => null,
}));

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

const linked: PlatformListingRow = {
  id: 'listing-2',
  platformSkuId: 'PLATFORM-40',
  name: 'Ao so mi',
  variation: null,
  status: 'linked',
  items: [{ code: 'AO-01', quantity: 2 }],
  referenceStock: null,
  appStock: null,
  suggestedCombo: null,
};

const second: PlatformListingRow = {
  ...pending,
  id: 'listing-3',
  platformSkuId: 'PLATFORM-42',
  name: 'Vay do',
  variation: null,
};

const combo: PlatformListingRow = {
  id: 'listing-4',
  platformSkuId: 'PLATFORM-43',
  name: 'Combo hoa',
  variation: null,
  status: 'pending',
  items: [
    { code: 'AO-01', quantity: 1 },
    { code: 'AO-02', quantity: 1 },
  ],
  referenceStock: null,
  appStock: null,
  suggestedCombo: null,
};

const items = [{ id: 'sku-1', code: 'AO-01', name: 'Ao so mi' }];

describe('PlatformProducts', () => {
  it('should list the pending products with a confirm action for the Admin', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('Vay hoa')).toBeInTheDocument();
    expect(screen.getByText(/PLATFORM-41/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  });

  it('should show the items and quantities of a linked product with a change action', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[linked]}
        status="linked"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('AO-01 × 2')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change link' }),
    ).toBeInTheDocument();
  });

  it('should show no action to a User, who only reads the list', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending]}
        status="pending"
        items={items}
        canEdit={false}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Confirm' }),
    ).not.toBeInTheDocument();
  });

  it('should show a combo row with its checkbox disabled and a note to confirm it one by one', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[combo]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    expect(
      screen.getByRole('checkbox', { name: 'Select Combo hoa' }),
    ).toBeDisabled();
    expect(screen.getByText('Confirm one by one')).toBeInTheDocument();
  });

  it('should select only the single-item rows of the page with select all', async () => {
    const user = userEvent.setup();
    renderWithIntl(
      <PlatformProducts
        paging={onePage(3)}
        rows={[pending, combo, second]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));

    expect(
      screen.getByRole('checkbox', { name: 'Select Vay hoa' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Vay do' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Combo hoa' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Confirm selected (2)' }),
    ).toBeInTheDocument();
  });

  it('should show no select all to a User, who only reads the list', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(2)}
        rows={[pending, second]}
        status="pending"
        items={items}
        canEdit={false}
      />,
    );

    expect(
      screen.queryByRole('checkbox', { name: 'Select all' }),
    ).not.toBeInTheDocument();
  });

  it('should confirm several pending products as single items in one request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending, second]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Select Vay hoa' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select Vay do' }));
    await user.click(
      screen.getByRole('button', { name: 'Confirm selected (2)' }),
    );

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Unit'), 'cai');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({
      action: 'single',
      listingIds: ['listing-1', 'listing-3'],
      components: [],
      unit: 'cai',
    });
  });

  it('should show the platform stock, your stock and the difference of a product', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[{ ...linked, referenceStock: 10, appStock: 4 }]}
        status="linked"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('Platform stock: 10')).toBeInTheDocument();
    expect(screen.getByText('Your stock: 4')).toBeInTheDocument();
    expect(screen.getByText('Difference: 6')).toBeInTheDocument();
  });

  it('should show a dash for a stock figure the product does not have', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[linked]}
        status="linked"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('Platform stock: —')).toBeInTheDocument();
    expect(screen.getByText('Your stock: —')).toBeInTheDocument();
    expect(screen.getByText('Difference: —')).toBeInTheDocument();
  });

  it('should show the suggested combo of a pending product', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[
          {
            ...pending,
            name: 'Combo 2 Vay hoa',
            suggestedCombo: { code: 'AO-01', quantity: 2 },
          },
        ]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('Suggested combo: 2 × AO-01')).toBeInTheDocument();
  });

  it('should offer the create-items action to the Admin on the pending tab only', () => {
    const { unmount } = renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending]}
        status="pending"
        items={items}
        canEdit
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    ).toBeInTheDocument();
    unmount();

    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[linked]}
        status="linked"
        items={items}
        canEdit
      />,
    );
    expect(
      screen.queryByRole('button', {
        name: 'Create items from pending products',
      }),
    ).not.toBeInTheDocument();
  });

  it('should disable the confirm action of a pending product when the Business has no item yet', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending]}
        status="pending"
        items={[]}
        canEdit
      />,
    );

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(
      screen.queryByRole('checkbox', { name: 'Select Vay hoa' }),
    ).not.toBeInTheDocument();
  });

  it('should still offer the create-items action when the Business has no item yet, since it creates them', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(1)}
        rows={[pending]}
        status="pending"
        items={[]}
        canEdit
      />,
    );

    expect(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    ).toBeInTheDocument();
  });

  it('should disable the create-items action when no product is pending', () => {
    renderWithIntl(
      <PlatformProducts
        paging={onePage(0)}
        rows={[]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    expect(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    ).toBeDisabled();
  });
});
