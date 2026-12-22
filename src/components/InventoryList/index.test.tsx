import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItemView, InventoryListPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryList } from '.';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const shirt: InventoryItemView = {
  id: 'sku-1',
  productId: 'product-1',
  name: 'Ao so mi',
  variant: 'M / Trang',
  code: 'AO-01',
  categoryId: 'category-1',
  categoryName: 'Ao',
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
  hasExpiringLot: false,
};

const jeans: InventoryItemView = {
  ...shirt,
  id: 'sku-2',
  productId: 'product-2',
  name: 'Quan jean',
  variant: null,
  code: 'QJ-01',
  categoryId: null,
  categoryName: null,
  sellingPrice: null,
  status: 'draft',
};

const pageOf = (items: InventoryItemView[]): InventoryListPage => ({
  items,
  paging: {
    page: 1,
    pageSize: 15,
    pageCount: 1,
    total: items.length,
    from: items.length ? 1 : 0,
    to: items.length,
  },
  categories: [{ id: 'category-1', name: 'Ao' }],
  hasCategories: true,
  hasVariants: true,
});

// One receipt of 3 units, so the history dialog shows "Stock: 3" and one Reverse button.
const mockHistoryApi = () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST')
        return Response.json({ id: 'move-2' }, { status: 201 });
      return Response.json({
        shown: 3,
        beyondStock: 0,
        movements: [
          {
            id: 'move-1',
            skuId: 'sku-1',
            movementType: 'receipt',
            quantity: 3,
            reasonCode: 'supplier_short',
            note: null,
            effectiveDate: '2026-12-01',
            reversesMovementId: null,
            createdBy: 'user-a',
            createdAt: '2026-12-01T03:00:00.000Z',
          },
        ],
      });
    }),
  );
};

const renderList = (
  overrides: Partial<Parameters<typeof InventoryList>[0]> = {},
) =>
  renderWithIntl(
    <InventoryList
      page={pageOf([shirt, jeans])}
      filter={{}}
      canEdit
      {...overrides}
    />,
  );

describe('InventoryList', () => {
  it('should show the nine columns of the item list', () => {
    renderList();

    for (const heading of [
      'Name',
      'Variant',
      'SKU code',
      'Category',
      'Selling price',
      'Main supplier',
      'Stock',
      'Reorder level',
      'Status',
    ]) {
      expect(
        screen.getAllByRole('columnheader', { name: heading }).length,
      ).toBeGreaterThan(0);
    }
  });

  it('should show "Uncategorised" for an item without a category', () => {
    renderList();

    expect(screen.getAllByText('Uncategorised').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ao').length).toBeGreaterThan(0);
  });

  it('should show "Not available yet" for the main supplier, which the ledger does not hold', () => {
    renderList();

    expect(
      screen.getAllByText('Not available yet').length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('0')).toBeNull();
  });

  it('should show "Opening stock not entered" with an "Enter stock" button for an Admin', () => {
    renderList({ canEdit: true });

    expect(
      screen.getAllByText('Opening stock not entered').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('button', { name: 'Enter stock' }).length,
    ).toBeGreaterThan(0);
  });

  it('should reload the list from the server after an opening stock count is saved', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? Response.json({ id: 'move-1' }, { status: 201 })
          : Response.json({}),
      ),
    );
    refresh.mockClear();
    renderList({ canEdit: true });

    await user.click(screen.getAllByRole('button', { name: 'Enter stock' })[0]);
    await user.type(
      screen.getByRole('spinbutton', { name: 'Counted quantity' }),
      '5',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('should show the new stock in the row as soon as a count is saved', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST')
          return Response.json({ id: 'move-1' }, { status: 201 });
        return Response.json({
          shown: 5,
          beyondStock: 0,
          movements: [],
        });
      }),
    );
    renderList({ canEdit: true });

    await user.click(screen.getAllByRole('button', { name: 'Enter stock' })[0]);
    await user.type(
      screen.getByRole('spinbutton', { name: 'Counted quantity' }),
      '5',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await within(screen.getByRole('table')).findByText('5'),
    ).toBeInTheDocument();
  });

  it('should open the stock history only once it has loaded, with a loader on its button', async () => {
    const user = userEvent.setup();
    let answer: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>(resolve => {
            answer = resolve;
          }),
      ),
    );
    renderList({ canEdit: true });

    await user.click(
      screen.getAllByRole('button', { name: 'View history' })[0],
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getAllByRole('status', { name: 'Loading history' }).length,
    ).toBeGreaterThan(0);

    answer(Response.json({ shown: 3, beyondStock: 0, movements: [] }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Stock: 3')).toBeInTheDocument();
  });

  it('should show an error and no dialog when the stock history cannot load', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('network down');
      }),
    );
    renderList({ canEdit: true });

    await user.click(
      screen.getAllByRole('button', { name: 'View history' })[0],
    );

    expect(
      await screen.findByText('Could not load the stock history. Try again.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('should open the stock history of an item from its row for an Admin', async () => {
    const user = userEvent.setup();
    renderList({ canEdit: true });

    await user.click(
      screen.getAllByRole('button', { name: 'View history' })[0],
    );

    expect(
      await screen.findByRole('heading', { name: 'Ao so mi' }),
    ).toBeInTheDocument();
  });

  it('should refresh the list after a line is reversed in the stock history', async () => {
    const user = userEvent.setup();
    refresh.mockClear();
    mockHistoryApi();
    renderList({ canEdit: true });

    await user.click(
      screen.getAllByRole('button', { name: 'View history' })[0],
    );
    await screen.findByText('Stock: 3');
    await user.click(screen.getByRole('button', { name: 'Reverse' }));
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(screen.getByRole('option', { name: 'Lost or missing' }));
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('should show no reversal control in the stock history to a User', async () => {
    const user = userEvent.setup();
    mockHistoryApi();
    renderList({ canEdit: false });

    await user.click(
      screen.getAllByRole('button', { name: 'View history' })[0],
    );
    await screen.findByText('Stock: 3');

    expect(screen.queryByRole('button', { name: 'Reverse' })).toBeNull();
  });

  it('should show no "Enter stock" button to a User', () => {
    renderList({ canEdit: false });

    expect(screen.queryByRole('button', { name: 'Enter stock' })).toBeNull();
  });

  it('should show the stock of an item whose opening stock is entered', () => {
    renderList({
      page: pageOf([{ ...shirt, openingStockEntered: true, stock: 12 }]),
    });

    expect(screen.getAllByText('12').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Enter stock' })).toBeNull();
  });

  it('should warn of the amount sold beyond stock instead of a negative figure', () => {
    renderList({
      page: pageOf([
        { ...shirt, openingStockEntered: true, stock: 0, beyondStock: 3 },
      ]),
    });

    expect(
      screen.getAllByText('Sold 3 beyond stock, check the count').length,
    ).toBeGreaterThan(0);
  });

  it('should warn the owner when an item counted at zero has no stock left', () => {
    renderList({
      page: pageOf([{ ...shirt, openingStockEntered: true, stock: 0 }]),
    });

    expect(
      screen.getAllByText('Out of stock, check the count').length,
    ).toBeGreaterThan(0);
  });

  it('should show the selling price in VND and "Not entered" when there is none', () => {
    renderList();

    expect(screen.getAllByText(/150[.,  ]?000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not entered').length).toBeGreaterThan(0);
  });

  it('should show the pending confirmation status of a draft item', () => {
    renderList();

    expect(screen.getAllByText('Pending confirmation').length).toBeGreaterThan(
      0,
    );
  });

  it('should show the Add item button and the edit controls to the Admin', () => {
    renderList({ canEdit: true });

    expect(
      screen.getByRole('button', { name: 'Add item' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Edit' }).length,
    ).toBeGreaterThan(0);
  });

  it('should hide every change control from a User with the Inventory permission', () => {
    renderList({ canEdit: false });

    expect(screen.queryByRole('button', { name: 'Add item' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
  });

  it('should show an empty state when no item matches', () => {
    renderList({ page: pageOf([]) });

    expect(
      screen.getByText(
        'No items found. Add one, or change the search or the filters.',
      ),
    ).toBeInTheDocument();
  });

  it('should label the filter form and offer the search and the four filters', () => {
    renderList();

    const form = screen.getByRole('search', { name: 'Inventory items' });
    expect(
      within(form).getByLabelText('Search by name or code'),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText('Pending confirmation'),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText('Opening stock not entered'),
    ).toBeInTheDocument();
    expect(
      within(form).getByRole('combobox', { name: 'Category' }),
    ).toBeInTheDocument();
    expect(
      within(form).getByRole('combobox', { name: 'Status' }),
    ).toBeInTheDocument();
  });

  it('should send an inactive status when the Admin deactivates an active item', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(shirt));
    vi.stubGlobal('fetch', fetchMock);
    renderList();

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Deactivate' })[0],
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/inventory-items/sku-1'),
      expect.objectContaining({
        method: 'PATCH',
        body: expect.stringContaining('"status":"inactive"'),
      }),
    );
  });

  it('should send an active status when the Admin reactivates an inactive item', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(shirt));
    vi.stubGlobal('fetch', fetchMock);
    renderList({ page: pageOf([{ ...shirt, status: 'inactive' }]) });

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Reactivate' })[0],
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/inventory-items/sku-1'),
      expect.objectContaining({
        method: 'PATCH',
        body: expect.stringContaining('"status":"active"'),
      }),
    );
  });
});

describe('InventoryList variant column', () => {
  it('should hide the variant column when no product has a variant', () => {
    renderList({
      page: { ...pageOf([jeans]), hasVariants: false },
    });

    expect(
      screen.queryByRole('columnheader', { name: 'Variant' }),
    ).not.toBeInTheDocument();
  });
});

describe('InventoryList category column', () => {
  it('should hide the category column and filter when no item has a category', () => {
    renderList({
      page: { ...pageOf([jeans]), hasCategories: false },
    });

    expect(
      screen.queryByRole('columnheader', { name: 'Category' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
  });
});
