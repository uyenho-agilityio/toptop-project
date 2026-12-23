# Spec: M3 Suppliers, Purchases, Payables, Average Cost and View Permissions

**Tickets:** T-76, T-77, T-78, T-79, T-80, T-81
**Milestone:** M3
**Status:** Approved by the product owner on 2026-12-08.

## Decisions

| ID | Answer |
| --- | --- |
| Q-SUP-1 | An item can be bought from several suppliers, with one **main supplier**. The app records suppliers from purchase records: the first one becomes the main supplier, and the Admin can change it. Purchase prices are kept per supplier. |
| Q-PUR-1 | Purchase records are on the Suppliers tab, with two item states: **Waiting for delivery** (stock not yet added; counts as incoming) and **Received** (the Admin corrects the quantity to what arrived, enters lots or serials, then confirms: stock is added, price and payable are recorded). |
| Q-PUR-2 | A received record cannot have its quantity edited; a mistake is fixed with an adjustment line. Deliveries in several parts are recorded as several purchase records. |
| Q-PUR-3 | Items can be bought in a purchase unit. The record keeps the conversion factor at that time and the line total. |
| Q-PAY-1 | The payment status is separate from the item status: **Not paid**, **Partly paid** (with the amount still owed), **Paid in full**. The app calculates it. |
| Q-PAY-2 | Button **Record payment**: amount, date, payment source (chosen from a list), note. A payment cannot exceed the amount owed. A mistake is cancelled with a reason, never deleted. The app records payments only; it does not move money. |
| Q-PAY-3 | A due date is optional. A supplier can have a standard "credit days" value to fill it in. **Due soon**: 7 days or less before the due date. **Overdue**: past the due date with an amount still owed. |
| Q-PAY-4 | A deposit paid before delivery is recorded on the "Waiting for delivery" record. |
| Q-ANL-1 | **Cost by method, per item.** A lot-tracked item (T-68) costs each unit at its lot's unit cost: the lot keeps the unit cost of the receipt that created it, and a receipt at a different unit price creates its own lot (T-27). An item tracked by quantity only keeps the **weighted average cost**, recalculated on each receipt; a sale does not change the average. The system stores total value and quantity, not a rounded unit price. M4 uses these figures as cost of goods. Amended 2026-12-18 (T-27). | Amended 2026-12-21 (T-156, T-157): an item with no receipt yet may carry an estimated unit cost (P-VAL-5).
| Q-PERM-1 | A User with the **Inventory** permission sees quantities, lots, expiry, serials and items to reorder, but no purchase money (purchase price, cost, stock value). |
| Q-PERM-2 | A User with the **Suppliers** permission sees suppliers, purchase records, purchase prices and payables. |
| Q-PERM-3 | The server never sends money figures to someone without the permission. |

## Behaviour

- **Suppliers (T-76):** name (required), contact person, phone, email, address, notes, lead time, credit days. Add, edit, deactivate.
- **Purchase records (T-77, T-79):** choose a supplier, date, item lines (quantity, unit, unit price), due date. The total is calculated. The record is saved only when the Admin confirms.
- **Payables (T-80):** total still owed, due soon, overdue. Only received records count towards payables.
- **Analysis (T-81):** total purchase value, by supplier, payables, purchase price history, latest purchases.

### Rounding of cost

When `n` units leave from a stock of `q` units with total value `v`, the cost of the units leaving is round(`v × n / q`), and the value left is `v` minus that amount. When the last unit leaves, the remaining value is taken exactly. Example: 3 units worth 1,000,000 VND leave one at a time, costing 333,333, then 333,334, then 333,333. The total is exactly 1,000,000.

## Additional decisions (approved 2026-12-08)

| ID | Answer |
| --- | --- |
| P-VAL-1 | Returned goods go back at the cost recorded when they left. Damaged goods record that value as a loss. |
| P-VAL-2 | A stock count that is more or less than the ledger is valued at the latest receipt lot cost for a lot-tracked item, and at the current average cost for an item tracked by quantity (Q-ANL-1). Amended 2026-12-18 (T-27). |
| P-VAL-3 | Opening stock can carry a unit cost (optional). Without one it is shown as "cost not entered" and is not counted as 0; the first receipt gives that cost to the stock that has none. | Amended 2026-12-21: the first real receipt replaces the estimate (P-VAL-5).
| P-VAL-4 | When stock is negative, the missing units take the latest receipt lot cost for a lot-tracked item, and the latest average cost for an item tracked by quantity (Q-ANL-1). The difference is corrected at the next receipt. Amended 2026-12-18 (T-27). |
| P-PAY-1 | A deposit is not counted as payable until the goods are received. If the deposit is larger than the amount received, show "Supplier holds a credit". |
| P-PUR-1 | A "Waiting for delivery" record can be edited and cancelled. |
| P-VAL-5 | An item tracked by quantity only, with no receipt yet, may carry an **estimated unit cost**, either from its listing price (Q-MAP-5), labelled "from listing price", or entered by the Admin by hand, labelled "entered by hand". The Admin may create the first estimate of such an item and edit it, and every create or edit goes to the change log. The first real receipt revalues the units on hand that still carry the estimate to the receipt's unit cost, by a revaluation line; units already sold keep the cost they had. The estimate is marked superseded and kept. Lot-tracked and serial items have no estimate. Added 2026-12-21 (T-156, T-157). |
| P-VAL-6 | For a combo listing, the estimated unit cost of each base item is the combo's listing price divided by N, rounded to whole VND, labelled "listing price divided by N". Added 2026-12-21 (T-156). |

## Acceptance criteria

- [ ] Confirming receipt creates the stock movement, purchase price and payable in one transaction.
- [ ] Payables = total of received records minus payments not cancelled.
- [ ] A payment above the amount owed is refused.
- [ ] Stock value is not off by a single unit after all stock has left.
- [ ] A User with the Inventory permission receives no money figure from the API.
