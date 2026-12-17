import type {
  OrderChannel,
  OrderOutcome,
  OrderSource,
  ShopPlatformCode,
} from '@/constants';
import type { OrderStatus } from './metrics';

// The order detail side panel (T-55): one order with all its lines. `source` is null for
// a hand-entered order, and `channel` is null when the file's Order Channel is not known;
// both show as "Không rõ". The cancel fields come from the file and are shown as they are
// written.
export type OrderDetailLine = {
  sku: string;
  productName: string | null;
  quantity: number;
  price: number;
  discount: number;
  value: number;
};

export type OrderDetail = {
  orderId: string;
  platformOrderId: string;
  platform: ShopPlatformCode;
  shopName: string;
  orderTime: string;
  status: OrderStatus;
  outcome: OrderOutcome;
  substatus: string | null;
  cancelReturnType: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  recipientProvince: string | null;
  paymentMethod: string | null;
  source: OrderSource | null;
  channel: OrderChannel | null;
  lines: OrderDetailLine[];
};
