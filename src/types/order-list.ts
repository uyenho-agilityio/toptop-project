import type { OrderOutcome, ShopPlatformCode } from '@/constants';
import type { OrderStatus } from './metrics';

// One row of the order list (T-54): one order line, with its order and shop.
// `source` says whether the order was hand-entered (manual) or came from a file.
export type OrderListRow = {
  lineId: string;
  orderId: string;
  platformOrderId: string;
  platform: ShopPlatformCode;
  shopName: string;
  orderTime: string;
  sku: string;
  productName: string | null;
  quantity: number;
  price: number;
  discount: number;
  value: number;
  status: OrderStatus;
  outcome: OrderOutcome;
  source: 'manual' | 'file';
};

// One page of the list: the rows of the page, the total of all matching lines.
export type OrderListPage = {
  rows: OrderListRow[];
  total: number;
  page: number;
  pageSize: number;
};
