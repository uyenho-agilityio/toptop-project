import { ORDER_STOCK_FLAGS, type OrderStockFlags } from '@/constants';

// The stock an imported order line moves (spec m3-inventory Q-STK-3, Q-STK-5; design Q4).
// Pure: the import writes what this returns, in the same transaction.
//
// Every order deducts when it is placed. A cancellation before shipment adds the posted
// units back. A cancellation after shipment, or a return, moves the returned units to the
// waiting list; the deduction stays until the Admin chooses Sellable.

export type OrderStockComponent = {
  skuId: string;
  /** Units of this SKU per unit of the platform product (listing component). */
  quantity: number;
  /** Net units already deducted for this line and SKU. */
  postedUnits: number;
};

export type OrderStockInput = {
  /** The stored status before this import; null for an order not seen before. */
  previousStatus: string | null;
  status: string;
  /** The line quantity in platform units. */
  quantity: number;
  /** The `Sku Quantity of return` of the line; 0 when empty. */
  returnedQuantity: number;
  components: OrderStockComponent[];
};

export type OrderStockMovement = {
  skuId: string;
  /** Signed ledger quantity of a sale; negative deducts, positive reverses a deduction. */
  sale: number;
  /** Units added back for a cancellation before shipment. */
  cancelRestock: number;
  /** Units that go to the waiting list for receipt. */
  waiting: number;
};

const NO_FLAGS: OrderStockFlags = {
  cancelled: false,
  shipped: false,
  lost: false,
};
const flagsOf = (status: string | null): OrderStockFlags =>
  (status !== null && ORDER_STOCK_FLAGS[status]) || NO_FLAGS;

export const planOrderStock = (
  input: OrderStockInput,
): OrderStockMovement[] => {
  const current = flagsOf(input.status);
  const previous = flagsOf(input.previousStatus);
  const isCancelledBeforeShipment = current.cancelled && !previous.shipped;
  const isAfterShipmentLoss =
    current.lost || (current.cancelled && previous.shipped);

  return input.components.map(component => {
    const target = isCancelledBeforeShipment
      ? 0
      : input.quantity * component.quantity;
    const delta = target - component.postedUnits;

    // A returned quantity that is given counts; when it is empty, the whole line counts
    // for a return or a cancellation after shipment.
    const waiting = isCancelledBeforeShipment
      ? 0
      : input.returnedQuantity > 0
        ? input.returnedQuantity * component.quantity
        : isAfterShipmentLoss
          ? input.quantity * component.quantity
          : 0;

    return {
      skuId: component.skuId,
      sale: isCancelledBeforeShipment ? 0 : 0 - delta,
      cancelRestock: isCancelledBeforeShipment ? component.postedUnits : 0,
      waiting,
    };
  });
};
