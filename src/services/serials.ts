import type { AssignSerialsInput } from '@/schemas';
import { httpClient } from './httpClient';

// Client calls to the serial API (T-136). The rules are on the server; these calls only send
// the input and read the answer.

export type SerialLookupResult = {
  serial: string;
  status: string;
  productName: string;
  receivedOn: string;
  soldOn: string | null;
  orderNumber: string | null;
  orderLineId: string | null;
};

// Looks up one serial in the Business (Q-TRK-5).
export const lookupSerial = (serial: string) =>
  httpClient.get<SerialLookupResult>(
    `/api/serials/lookup?${new URLSearchParams({ serial })}`,
  );

// Links serials to an order line at packing (Q-TRK-5).
export const assignSerials = (orderLineId: string, input: AssignSerialsInput) =>
  httpClient.post<{ id: string; assigned: number }>(
    `/api/order-lines/${encodeURIComponent(orderLineId)}/serials`,
    input,
  );

// One order line still missing serials, for the Inventory tab (Q-TRK-5).
export type WaitingSerialLine = {
  orderLineId: string;
  skuId: string;
  orderNumber: string;
  productName: string;
  skuCode: string;
  unassigned: number;
};

export type WaitingSerialsResult = {
  lines: WaitingSerialLine[];
  units: number;
};

export const listWaitingSerials = () =>
  httpClient.get<WaitingSerialsResult>('/api/serials/waiting');
