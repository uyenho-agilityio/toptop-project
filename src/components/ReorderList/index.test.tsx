import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PurchaseItemOption,
  ReorderListPage,
  ReorderListRow,
  SupplierView,
} from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ReorderList } from '.';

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

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const supplier: SupplierView = {
  id: 'supplier-1',
  name: 'Supplier A',
  contactPerson: null,
  phone: null,
  email: null,
  address: null,
  notes: null,
  leadTimeDays: 5,
  creditDays: null,
  status: 'active',
} as SupplierView;

const shirt: PurchaseItemOption = {
  skuId: 'sku-1',
  code: 'AO-01',
  name: 'Ao so mi',
  unit: 'cai',
  purchaseUnit: null,
};

afterEach(() => {
  cleanup();
});

const row = (overrides: Partial<ReorderListRow> = {}): ReorderListRow => ({
  skuId: 'sku-1',
  name: 'Ao so mi',
  variant: 'Trang / M',
  code: 'AO-01',
  unit: 'cai',
  stock: 9,
  reorderPoint: 19,
  onOrder: 4,
  suggestedQuantity: 6,
  leadTimeDays: 5,
  supplierId: 'supplier-1',
  supplierName: 'Supplier A',
  isOutOfStock: false,
  reminder: 'orderToday',
  ...overrides,
});

const page = (rows: ReorderListRow[], uncheckedCount = 0): ReorderListPage => ({
  rows,
  uncheckedCount,
  canSeeSuppliers: true,
  paging: onePage(rows.length),
});

const renderList = (listPage: ReorderListPage, canEdit: boolean) =>
  renderWithIntl(
    <ReorderList
      page={listPage}
      suppliers={[supplier]}
      items={[shirt]}
      canEdit={canEdit}
    />,
  );

describe('ReorderList', () => {
  it('should list each item with its stock, reorder point and quantity on order', () => {
    renderList(page([row()]), false);

    expect(screen.getByText('Ao so mi Trang / M')).toBeInTheDocument();
    expect(screen.getByText('AO-01')).toBeInTheDocument();
    expect(screen.getByText('Supplier A')).toBeInTheDocument();
    expect(screen.getByText('On order: 4')).toBeInTheDocument();
  });

  it('should say to order today when stock is at the reorder point', () => {
    renderList(page([row()]), false);

    expect(
      screen.getByText('Order today: the supplier delivers in 5 days'),
    ).toBeInTheDocument();
  });

  it('should say to order now when the item is out of stock', () => {
    renderList(
      page([row({ stock: 0, isOutOfStock: true, reminder: 'orderNow' })]),
      false,
    );

    expect(
      screen.getByText('Order now: the supplier delivers in 5 days'),
    ).toBeInTheDocument();
  });

  it('should ask for the lead time when it is missing, with no supplier reminder', () => {
    renderList(
      page([
        row({
          leadTimeDays: null,
          suggestedQuantity: 6,
          reminder: 'leadTimeMissing',
        }),
      ]),
      false,
    );

    expect(
      screen.getByText('Set the lead time to get a reminder'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/delivers in/)).not.toBeInTheDocument();
  });

  it('should say how many items could not be checked', () => {
    renderList(page([row()], 2), false);

    expect(
      screen.getByText('2 items could not be checked: no lead time.'),
    ).toBeInTheDocument();
  });

  it('should show an empty message when no item needs reordering', () => {
    renderList(page([]), false);

    expect(screen.getByText('No items to reorder.')).toBeInTheDocument();
  });

  it('should show no money figure to a User', () => {
    const { container } = renderList(page([row()]), false);

    expect(container.textContent).not.toMatch(/₫|VND|đ\b/);
  });

  it('should offer "Create purchase" to the Admin only', () => {
    const { unmount } = renderList(page([row()]), false);
    expect(
      screen.queryByRole('button', { name: 'Create purchase' }),
    ).not.toBeInTheDocument();
    unmount();

    renderList(page([row()]), true);
    expect(
      screen.getByRole('button', { name: 'Create purchase' }),
    ).toBeInTheDocument();
  });

  it('should open the purchase form pre-filled with the item, its suggested quantity and supplier', async () => {
    const user = userEvent.setup();
    renderList(page([row()]), true);

    await user.click(screen.getByRole('button', { name: 'Create purchase' }));

    expect(
      await screen.findByRole('combobox', { name: 'Item 1' }),
    ).toHaveTextContent('AO-01 · Ao so mi');
    expect(screen.getByDisplayValue('6')).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).toHaveTextContent('Supplier A');
  });

  it('should open the form with no supplier when the item has no main supplier', async () => {
    const user = userEvent.setup();
    renderList(page([row({ supplierId: null, supplierName: null })]), true);

    await user.click(screen.getByRole('button', { name: 'Create purchase' }));

    expect(
      await screen.findByRole('combobox', { name: 'Supplier' }),
    ).not.toHaveTextContent('Supplier A');
  });

  it('should not show a reorder point when none can be worked out yet', () => {
    renderList(
      page([
        row({
          reorderPoint: null,
          leadTimeDays: null,
          reminder: 'leadTimeMissing',
          suggestedQuantity: null,
        }),
      ]),
      false,
    );

    expect(screen.queryByText(/Reorder point:/)).not.toBeInTheDocument();
  });

  it('should leave out the supplier line when the person cannot see suppliers', () => {
    renderWithIntl(
      <ReorderList
        page={{
          rows: [row()],
          uncheckedCount: 0,
          canSeeSuppliers: false,
          paging: onePage(1),
        }}
        suppliers={[]}
        items={[]}
        canEdit={false}
      />,
    );

    expect(screen.queryByText('Supplier A')).not.toBeInTheDocument();
    expect(screen.queryByText('No main supplier')).not.toBeInTheDocument();
  });
});
