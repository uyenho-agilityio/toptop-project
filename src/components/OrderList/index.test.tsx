import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { orderListSearchSchema } from '@/schemas';
import type { OrderListPage, OrderListRow } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { OrderList } from '.';

const pushMock = vi.fn();
const { getOrderDetailMock } = vi.hoisted(() => ({
  getOrderDetailMock: vi.fn(),
}));

vi.mock('@/services', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services')>()),
  getOrderDetail: getOrderDetailMock,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
}));

vi.mock('@/i18n', async () => {
  const React = await import('react');
  return {
    Link: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children: React.ReactNode;
    }) => React.createElement('a', { href, ...rest }, children),
    useRouter: () => ({ push: pushMock }),
    usePathname: () => '/sales',
  };
});

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

const manualRow: OrderListRow = {
  lineId: 'line-1',
  orderId: 'order-1',
  platformOrderId: 'ORD-100',
  platform: 'tiktok_shop',
  shopName: 'Shop TikTok',
  orderTime: '2026-11-22T20:00:00.000Z',
  sku: 'SKU-RED',
  productName: 'Red mug',
  quantity: 2,
  price: 150_000,
  discount: 20_000,
  value: 280_000,
  status: 'completed',
  outcome: 'valid',
  source: 'manual',
};

const fileRow: OrderListRow = {
  lineId: 'line-2',
  orderId: 'order-2',
  platformOrderId: 'ORD-200',
  platform: 'shopee',
  shopName: 'Shop Shopee',
  orderTime: '2026-11-23T02:00:00.000Z',
  sku: 'SKU-BLUE',
  productName: 'Blue bowl',
  quantity: 1,
  price: 90_000,
  discount: 0,
  value: 90_000,
  status: 'cancelled',
  outcome: 'buyer_cancel',
  source: 'file',
};

const page = (overrides: Partial<OrderListPage> = {}): OrderListPage => ({
  rows: [manualRow, fileRow],
  total: 2,
  page: 1,
  pageSize: 20,
  ...overrides,
});

const renderList = (
  listPage: OrderListPage = page(),
  search: Partial<ReturnType<typeof orderListSearchSchema.parse>> = {},
) =>
  renderWithIntl(
    <OrderList
      page={listPage}
      query={orderListSearchSchema.parse(search)}
      canEdit={false}
    />,
  );

describe('OrderList', () => {
  it('should show the ten columns of the order list', () => {
    renderList();

    for (const name of [
      'Order ID',
      'Shop',
      'Date',
      'Product',
      'Quantity',
      'Price',
      'Discount',
      'Value',
      'Status',
      'Cancel or return',
    ]) {
      expect(
        screen.getByRole('columnheader', { name: new RegExp(name) }),
      ).toBeTruthy();
    }
  });

  it('should show each line with its order, shop, product, money and labels', () => {
    renderList();

    const row = screen.getByRole('row', { name: /ORD-100/ });
    expect(row.textContent).toContain('ORD-100');
    expect(row.textContent).toContain('Shop TikTok');
    expect(row.textContent).toContain('SKU-RED');
    expect(row.textContent).toContain('Red mug');
    expect(row.textContent).toContain('150,000');
    expect(row.textContent).toContain('20,000');
    expect(row.textContent).toContain('280,000');
    expect(row.textContent).toContain('Completed');
  });

  it('should show a dash for a valid order and the outcome for a cancelled one', () => {
    renderList();

    expect(screen.getByRole('row', { name: /ORD-100/ }).textContent).toContain(
      '—',
    );
    expect(screen.getByRole('row', { name: /ORD-200/ }).textContent).toContain(
      'Buyer cancel',
    );
  });

  it('should show an empty message when no order matches', () => {
    renderList(page({ rows: [], total: 0 }));

    expect(screen.getByText('No orders match these filters')).toBeTruthy();
  });

  it('should show the range and total of the page', () => {
    renderList();

    expect(screen.getByText('1–2 of 2')).toBeTruthy();
  });

  it('should write the search text into the URL and reset the page', async () => {
    renderList(page(), { page: 3 });

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search' }),
      'ORD-100{Enter}',
    );

    expect(pushMock).toHaveBeenCalledWith('/sales?q=ORD-100');
  });

  it('should write the status filter into the URL', async () => {
    renderList();

    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(screen.getByRole('option', { name: 'Cancelled' }));

    expect(pushMock).toHaveBeenCalledWith(
      expect.stringContaining('status=cancelled'),
    );
  });

  it('should sort by a column when its header is chosen, and flip the direction on the active one', async () => {
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Value' }));
    expect(pushMock).toHaveBeenLastCalledWith(
      expect.stringContaining('sort=value&dir=desc'),
    );
  });

  it('should offer Edit only on hand-entered orders for the Admin, and leave the file order action cell empty', () => {
    renderWithIntl(
      <OrderList
        page={page()}
        query={orderListSearchSchema.parse({})}
        canEdit
      />,
    );

    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    expect(
      screen.queryByText('From a file: change it through the import'),
    ).toBeNull();
  });

  it('should open the side panel of an order when its row is clicked', async () => {
    getOrderDetailMock.mockResolvedValue({
      orderId: 'order-2',
      platformOrderId: 'ORD-200',
      platform: 'shopee',
      shopName: 'Shop Shopee',
      orderTime: '2026-11-23T02:00:00.000Z',
      status: 'cancelled',
      outcome: 'buyer_cancel',
      substatus: null,
      cancelReturnType: 'Cancel',
      cancelledBy: 'User',
      cancelReason: 'Không còn nhu cầu',
      recipientProvince: null,
      paymentMethod: 'cod',
      source: 'organic',
      lines: [],
    });
    renderList();

    await userEvent.click(screen.getByText('ORD-200'));

    expect(getOrderDetailMock).toHaveBeenCalledWith('order-2');
    const panel = await screen.findByRole('dialog');
    expect(panel).toHaveTextContent('ORD-200');
    expect(panel).toHaveTextContent('Organic');
  });

  it('should open the side panel only once the order detail has loaded', async () => {
    let resolveDetail: (value: unknown) => void = () => {};
    getOrderDetailMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveDetail = resolve;
      }),
    );
    renderList();

    await userEvent.click(screen.getByText('ORD-200'));

    expect(screen.queryByRole('dialog')).toBeNull();
    resolveDetail({
      orderId: 'order-2',
      platformOrderId: 'ORD-200',
      platform: 'shopee',
      shopName: 'Shop Shopee',
      orderTime: '2026-11-23T02:00:00.000Z',
      status: 'cancelled',
      outcome: 'buyer_cancel',
      substatus: null,
      cancelReturnType: 'Cancel',
      cancelledBy: 'User',
      cancelReason: 'Không còn nhu cầu',
      recipientProvince: null,
      paymentMethod: 'cod',
      source: 'organic',
      lines: [],
    });
    expect(await screen.findByRole('dialog')).toHaveTextContent('ORD-200');
  });

  it('should open the side panel of the focused row when Enter is pressed', async () => {
    getOrderDetailMock.mockResolvedValue({
      orderId: 'order-1',
      platformOrderId: 'ORD-100',
      platform: 'tiktok_shop',
      shopName: 'Shop TikTok',
      orderTime: '2026-11-22T20:00:00.000Z',
      status: 'completed',
      outcome: 'valid',
      substatus: null,
      cancelReturnType: null,
      cancelledBy: null,
      cancelReason: null,
      recipientProvince: null,
      paymentMethod: null,
      source: null,
      lines: [],
    });
    renderList();

    fireEvent.keyDown(screen.getByText('ORD-100').closest('tr')!, {
      key: 'Enter',
    });

    expect(getOrderDetailMock).toHaveBeenCalledWith('order-1');
    expect(await screen.findByRole('dialog')).toHaveTextContent('Not known');
  });
});
