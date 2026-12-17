import type { OrderDetail } from '@/types';
import { httpClient } from './httpClient';

// Client call to one order for the side panel (T-55). The server checks the Sales grant.
export const getOrderDetail = (orderId: string) =>
  httpClient.get<OrderDetail>(`/api/orders/${orderId}`);
