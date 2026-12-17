import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderDetail } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { OrderDetailPanel } from '.';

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
    useRouter: () => ({ push: vi.fn() }),
    usePathname: () => '/sales',
  };
});

afterEach(() => {
  cleanup();
});

const cancelledOrder: OrderDetail = {
  orderId: 'order-1',
  platformOrderId: 'FAKE-PANEL-1',
  platform: 'tiktok_shop',
  shopName: 'Shop Mau',
  orderTime: '2026-11-22T20:00:00.000Z',
  status: 'cancelled',
  outcome: 'buyer_cancel',
  substatus: 'Hủy khi chưa giao',
  cancelReturnType: 'Cancel',
  cancelledBy: 'User',
  cancelReason: 'Không còn nhu cầu',
  recipientProvince: 'Hà Nội',
  paymentMethod: 'cod',
  source: 'organic',
  channel: 'live',
  lines: [
    {
      sku: 'FAKE-SKU-A',
      productName: 'Áo mẫu',
      quantity: 2,
      price: 100000,
      discount: 10000,
      value: 190000,
    },
  ],
};

const completedFileOrder: OrderDetail = {
  ...cancelledOrder,
  platformOrderId: 'FAKE-PANEL-2',
  status: 'completed',
  outcome: 'valid',
  substatus: null,
  cancelReturnType: null,
  cancelledBy: null,
  cancelReason: null,
  source: 'organic',
  channel: 'product_cards',
};

const manualOrder: OrderDetail = {
  ...completedFileOrder,
  platformOrderId: 'FAKE-PANEL-3',
  source: null,
  channel: null,
};

describe('OrderDetailPanel', () => {
  it('should show the full order, its cancel reason and the source of a cancelled order', () => {
    renderWithIntl(
      <OrderDetailPanel
        detail={cancelledOrder}
        isOpen
        onOpenChange={vi.fn()}
      />,
      'vi',
    );

    expect(screen.getByText('FAKE-PANEL-1')).toBeInTheDocument();
    expect(screen.getByText('Đã hủy')).toBeInTheDocument();
    expect(screen.getByText('Người mua hủy')).toBeInTheDocument();
    expect(screen.getByText('Không còn nhu cầu')).toBeInTheDocument();
    expect(screen.getByText('Organic')).toBeInTheDocument();
    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByText('Áo mẫu')).toBeInTheDocument();
  });

  it('should hide the cancel or return reason for an order that was not cancelled', () => {
    renderWithIntl(
      <OrderDetailPanel
        detail={completedFileOrder}
        isOpen
        onOpenChange={vi.fn()}
      />,
      'vi',
    );

    expect(
      screen.queryByText('Lý do hủy hoặc trả hàng'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Organic')).toBeInTheDocument();
    expect(screen.getByText('Product cards')).toBeInTheDocument();
  });

  it('should show the source and the channel as not known for a hand-entered order', () => {
    renderWithIntl(
      <OrderDetailPanel detail={manualOrder} isOpen onOpenChange={vi.fn()} />,
      'vi',
    );

    expect(screen.getAllByText('Không rõ')).toHaveLength(2);
  });
});
