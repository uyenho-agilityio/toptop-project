# Spec: M3 Stock, Lot and Serial Tracking, Reorder Points

**Tickets:** T-67, T-68, T-69, T-70, T-71, T-72, T-73, T-74, T-75, T-136
**Milestone:** M3
**Status:** Approved by the product owner on 2026-12-08.

## Decisions

| ID | Answer |
| --- | --- |
| Q-STK-1 | Each Business has one stock pool. The database has a stock-location table with one default row per Business, hidden from the UI. |
| Q-STK-2 | Stock is the sum of the **stock ledger** lines. The stock figure is never edited directly. |
| Q-STK-3 | **An order deducts stock at once.** A platform product not yet confirmed deducts when it is confirmed. The Inventory tab warns "N items awaiting confirmation, M orders not yet deducted". Exception: a serial item deducts only when its serials are assigned (Q-TRK-5). Changed 2026-12-15. |
| Q-STK-4 | **A stock count is a checkpoint.** Orders older than the checkpoint stay in history but do not change the counted figure. Orders not yet shipped at the count still deduct. Recounting creates a new checkpoint and an adjustment line. | Added 2026-12-21: the Admin may also correct the unit cost of units on hand at a count (P-STK-4).
| Q-STK-5 | Stock is added back only when a cancellation or return is finished and the goods are back. Cancelled before shipping: added back automatically. Cancelled or returned after shipping: goes to "Returns awaiting receipt"; the Admin chooses **Sellable** (added back), **Damaged** or **Not received** (not added). |
| Q-STK-6 | There is no switch to turn automatic stock deduction off. |
| Q-STK-7 | An item never counted shows **"Opening stock not entered"** with a "Enter stock" button (Users see no button). The top of the tab counts the items missing stock and offers "Bulk entry". No negative figure or warning is shown for these items. |
| Q-TRK-1 | Each product chooses one tracking mode: **Quantity only** (default), **Lot and expiry**, or **Serial number**. Fields of the modes not chosen are hidden. |
| Q-TRK-2 | Lots: expiry date required; lot code (generated if empty) and manufacturing date optional. |
| Q-TRK-3 | Stock leaves the lot that expires soonest first. Expired lots are not deducted and do not count as sellable stock. Expiry warning 30 days before, changeable by the Admin. |
| Q-TRK-4 | Turning on lot tracking when stock exists: the Admin must split the existing stock into lots first. |
| Q-TRK-5 | Serials: entered on receipt (scan, paste a list, or enter a range); the count must match the quantity and no serial can repeat. A serial item cannot leave stock without its serials: an order for it deducts stock only once every unit has its serial assigned (at packing), dated the day of assignment. An order still waiting for serials does not deduct; the Inventory tab counts those units and warns. A return picks the exact serials. An order that never got its serials can still take a return: the returned serials are in stock and are linked to the order line, as long as the line has units left to assign. Looking up one serial shows where it came from and which order sold it. A returned unit that is sold again keeps its earlier order in the serial history, so the earlier order still shows the unit it had. A User with the inventory grant may assign serials at packing, the one write a User makes through the API (see m1-auth-permissions). Two requests for one order line are serialized, so the line never links more serials than it has units. Changed 2026-12-15 (previously: an order deducted at once with serials "Not assigned"). |
| Q-ROP-1 | Reorder point = average units sold per day × supplier lead time in days + safety stock. The average is over a number of recent days that the Admin chooses from a list (7, 14, 30, 60, 90), default 30, applied to the whole Business. The list and default are constants in `src/constants`. Cancelled orders are not counted; quantities are counted in inventory items. Lead time comes from the main supplier and can be overridden per product. Safety stock defaults to 0. |
| Q-ROP-2 | When the Admin sets a **manual reorder level**, it replaces the calculated point, and the label "Set manually" shows. |
| Q-ROP-3 | An "i" icon explains the formula. The formula sits in one module, so it can be changed per industry later. |
| Q-ROP-4 | Missing inputs: no calculated figure; the screen says what is missing. |
| Q-ANL-2 | Slow-moving: in stock but no sale for 30 days (choose 30, 60 or 90). Stock age: under 30, 30 to 90, over 90 days; older stock is treated as sold first. |

## Behaviour

### Receipts, issues, adjustments (T-72)

Movement types: opening stock or stock count, receipt, sale, cancellation added back, return added back, damage, other issue, adjustment. Added 2026-12-21: revaluation (a change of value only, for units on hand, quantity 0). A movement entered by the Admin needs a reason from a list (with "Other" and a note). A posted movement is never edited or deleted; a mistake is fixed with an opposite line.

### Stock deduction from orders (T-73)

| Order state | Effect |
| --- | --- |
| Pending shipment, in transit, completed | Deduct per the platform link |
| Cancelled, before shipment | Added back automatically |
| Cancelled after shipment, or returned | Waits for the Admin to confirm receipt |

A partial return: only the returned quantity goes to the waiting list. When a re-import changes status or quantity, only the difference is recorded.

### Overview and analysis (T-74, T-75)

Total products, items, total quantity, stock value (per permission), low stock, out of stock, slow-moving; stock-age report and movement history.

### Items to reorder (T-71)

Lists items out of stock or at their reorder point, with the quantity on order and a reminder such as "Order today: the supplier delivers in 5 days". A button creates a purchase record pre-filled.

## Edge cases

- Orders larger than stock: still deducted, a "Sold beyond stock" warning shows (display rule P-STK-1).
- Not enough stock in unexpired lots: the missing part is recorded without a lot, with a warning.
- A re-import changes the quantity of an order: only the difference is adjusted, the whole order is not deducted again.
- Returns waiting too long are highlighted so the seller can raise a claim with the platform.

## Additional decisions (approved 2026-12-08)

| ID | Answer |
| --- | --- |
| P-STK-1 | Ledger keeps the true figure even when negative, but **the screen and dashboard never show a negative**: the item shows 0 with a warning "Sold N beyond stock, check the count"; total quantity and value count that item as 0; a separate figure "Items sold beyond stock" links to resolve them. Creating a catch-up receipt or recounting clears the warning. |
| P-STK-2 | "Waiting too long" means more than 7 days. |
| P-STK-3 | Changing the tracking mode when stock exists requires entering lots or serials for the stock on hand. |
| P-STK-4 | A unit-cost correction at a stock count writes a **revaluation** line for the units on hand at that moment. Units already sold keep their cost. A count that changes price and quantity writes both lines in one transaction. Added 2026-12-21 (T-158). |

## Acceptance criteria

- [ ] Stock changes at once when an order arrives; re-importing the same file changes nothing.
- [ ] A cancellation before shipment is added back automatically; a return is added back only when the Admin chooses "Sellable".
- [ ] An order older than the stock count does not change the counted figure.
- [ ] An item tracked by quantity shows no lot or serial fields.
- [ ] Lots nearest expiry are deducted first; expired lots are not in sellable stock.
- [ ] Serials cannot repeat and their history can be looked up.
- [ ] Reorder point follows the formula; a manual reorder level takes priority.
