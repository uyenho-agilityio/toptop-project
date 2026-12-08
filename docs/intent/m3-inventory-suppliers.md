# Milestone 3 Intent: Products, Inventory and Suppliers

**Milestone:** M3, "Products, inventory, suppliers" (21 tickets, see `docs/tickets/`)
**Source:** Build Plan, section 5 (Milestones and tasks), plus the product owner's decisions of 2026-12-08
**Status:** Approved by the product owner on 2026-12-08.

## Goal

An Admin knows what stock the Business holds, how much of it there is, what it is worth, when to reorder, and how much is still owed to suppliers. Products are kept once for the whole Business and sold on several platforms and shops, and they share one stock figure. The way products are managed must work for every industry, not only for one.

M3 keeps every rule from M1 and M2: only the Admin enters or changes data, Users are view-only, money is whole VND, missing data is shown as "not available yet" (with what is missing) instead of 0, every Admin change goes to the change log, and each Business's data stays separate.

## Definition of done

- Inventory items are created from order files, from platform product files, from the TopTop template, or by hand. Each platform product is linked to an inventory item, including combos.
- An order changes stock at once. Cancellations and returns add stock back only when they are finished and the goods are back.
- Each product is tracked by quantity, by lot and expiry, or by serial number.
- The app reminds the Admin what to reorder. The Admin creates purchase records, confirms receipt, records payments, and supplier payables are correct.
- Stock value uses average cost, and rounding does not drift the total.

## Changes from the Build Plan

| Change | Decision |
| --- | --- |
| T-39 (template files) is in M3: templates for products, opening stock and purchase records. | Q-TPL-2 |
| New ticket **T-135**: import the platform's product file. | Q-MAP-3 |
| New ticket **T-136**: track by serial number or IMEI. | Q-TRK-5 |
| The app creates items marked "Pending confirmation" from unknown platform products. | Q-MAP-4 |
| The tickbox that turns automatic stock deduction off (T-73) is removed. | Q-STK-6 |
| Average cost is decided in M3 (not M4). M4 only uses it. | Q-ANL-1 |

## UI and UX principles

- A first-time reader understands each label and button without help.
- Choose from lists where possible; only ask for what is really needed.
- When data is missing, say what is missing and give a button to fix it.
- Each computed figure or formula has an "i" icon that explains it in plain words.
- Repeated work can be done in bulk.

## Out of scope

- Several stock locations and moving stock between them.
- Reconciling payables with suppliers; moving real money.
- Automatic sync through platform APIs and pushing stock back to platforms (M9).
- Cost of goods in the profit-and-loss chain and the "Cash available" card (M4); the alert engine and notification delivery (M6).

## Details

- Specs: `docs/spec/m3-catalog.md` (products and platform links), `docs/spec/m3-inventory.md` (stock, lots, serials, reorder), `docs/spec/m3-suppliers.md` (suppliers, purchases, payables, average cost, view permissions)
- Data model: `docs/design/m3-data-model.md`
