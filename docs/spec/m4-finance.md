# Spec: M4 Finance (Fixed Expenses, Other Income and Expenses, Profit and Loss, Access, Export, Fee Check, Settlement Reconciliation)

**Tickets:** T-85 `expense`, T-86 `other`, T-84 `pnl`, T-89 `finperm`, T-41 `export` (Finance part), T-144 `feecheck` (new), T-145 `settlerecon` (new)
**Milestone:** M4
**Status:** Approved by the product owner on 2026-12-16.

## Decisions

| ID | Answer | Status |
| --- | --- | --- |
| Q-FIN-1 | **Fixed expenses are entered per month**, each with a category: warehouse rent, salaries, accounting, software, internet, other. An item is either "repeats monthly" (copied to the next month, editable per month) or for one month only. Edits and deletions go to the change log. | Decided 2026-12-16 |
| Q-FIN-2 | **Other income and expenses** (loan interest, platform bonuses, ...): entered by date, type Income or Expense, amount, note. The "Other income and expenses" line shows in the P&L only when the period has data (Build Plan). | Decided (Build Plan) |
| Q-FIN-3 | **Profit and loss as the Prototype `calc()`:** gross sales → discounts → cancelled and returned revenue → net revenue → cost of goods → gross profit → variable costs (platform fee, transaction fee, shipping, packaging, affiliate, ads, return cost) → contribution profit → fixed expenses → operating profit → other income, other expenses → profit before tax. Each line shows the current period, the previous period, the change (profit lines: amount of money) and the % of net revenue. | Decided 2026-12-16 (as the Prototype) |
| Q-FIN-4 | **Ads in the P&L:** M4 has no ads data (M5). The ads line is **0 VND** with the note "no ads data entered yet", and profit is still computed. Once M5 brings ads data, the line fills in. | Decided 2026-12-16 (Q10) |
| Q-FIN-5 | **Access:** the Finance tab is visible only to the Admin and to Users granted the Finance module, read-only. The server sends no Finance money figure to anyone without the permission (Q-PERM-3). The Tax tab stays hidden from Users. | Decided (Build Plan, M1) |
| Q-FIN-6 | **CSV export** for Finance: the P&L and the expense list, for the selected period, platform and shop; UTF-8 with BOM and the same formula protection as the M2 problem file; the API checks permission. | Decided 2026-12-16 (as T-41) |

## Behaviour

- **Fixed expenses (T-85):** a list per month, button "Add expense" (name, category, monthly amount, repeats or not). Totals per category. Users view only.
- **Other income and expenses (T-86):** a list per period, button "Add item".
- **Cost settings** (for m4-profit-engine, Q-PRF-3): one card per platform with editable inputs. Fees: a switch between **Total fee rate** (one % field) and **Split** (platform fee %, transaction fee % plus fixed amount per order, other fees %). Then seller-paid shipping and packaging per order. No value is pre-filled. Changing a rate recomputes unsettled orders (Q-PRF-9) and is logged.
- **Profit and loss (T-84):** the table of Q-FIN-3. Each line has an "i"; a line with an estimated part shows "includes X estimated". A "not available yet" line says what is missing and links to the fix.

## Edge cases

- A month with no fixed expenses entered: fixed expenses are "not available yet" for that month's days; operating profit and profit before tax are "not available yet". A month entered as 0 is 0.
- A period across two months: each day takes the share of its own month.
- Filtering one shop with no revenue in the period: its share is 0, so its allocated fixed expenses are 0.

## Acceptance criteria

- [ ] The P&L chain matches the sample dataset, from gross sales to profit before tax.
- [ ] Fixed expenses allocated to all shops add up to the Business's fixed expenses for the period.
- [ ] The other income and expenses line shows only when there is data.
- [ ] A User without Finance permission gets 403 from the API and does not see the tab.
- [ ] The CSV file follows the period and filters and has formula protection.
- [ ] Cost settings accept either one total fee rate or split rates per platform, are editable by the Admin only, and a change recomputes unsettled orders.

## Reconciliation from imported files

Only files already imported are used. Bank payout matching and VAT invoice reconciliation are out of scope (Q-REC-2).

### Files the app already imports (code checked 2026-12-15)

| File | Imported? | Columns about fees and money |
| --- | --- | --- |
| TikTok Shop orders | Yes (`sales_order`, `order_line`, `raw`) | `SKU Platform Discount`, `SKU Seller Discount`, `SKU Subtotal After Discount`, `Original Shipping Fee`, `Shipping Fee After Discount`, `Shipping Fee Seller Discount`, `Shipping Fee Platform Discount`, `Payment platform discount`, `Taxes`, `Order Amount`, `Order Refund Amount`. **No platform fee, transaction fee or commission column.** |
| TikTok Shop settlement (income) | Yes (`settlement_line`; all 68 columns kept in `raw`) | `Tổng doanh thu`, `Tổng phí` (stored as columns), `Tổng số tiền quyết toán`; the detailed fee lines are in `raw` |
| TikTok Shop unsettled orders | Yes (`settlement_line` with an unsettled status) | `Số tiền quyết toán ước tính`, `Thời gian quyết toán dự kiến`, `Lý do chưa quyết toán` |
| TikTok Shop affiliate orders | Yes (`affiliate_line`) | estimated and actual commission |

### Fee check (T-144 `feecheck`, new)

| ID | Answer | Status |
| --- | --- | --- |
| Q-FEE-1 | Compare each order's **actual fees** with the **expected fees** from the configured rates (Q-PRF-3). The order file has no fee columns, so actual fees come from the imported **settlement file** (`Tổng phí` and the detailed fee lines in `raw`). Unsettled orders are not checked. Seller guides suggest checking platform and affiliate fees every two weeks or monthly, to catch wrongly computed fees and wrong weight penalties. | Decided 2026-12-16 (Q12) |
| Q-FEE-2 | An order is flagged when its actual fees differ from the expected fees by more than 2 percentage points of order value **and** more than 5,000 VND (tolerance in the thresholds table, Q-THR-1). The list shows expected fees, actual fees, the difference and the fee line that differs most. Without configured rates, the feature shows "not available yet". | Decided 2026-12-16 (Q12) |

### Settlement reconciliation per order (T-145 `settlerecon`, new)

| ID | Answer | Status |
| --- | --- | --- |
| Q-REC-1 | Group settlement transactions by order id (an order can have several rows; M2 keeps every row). For each valid order, compare the **expected amount** (Q-REC-3, or `Số tiền quyết toán ước tính` from the unsettled file) with the **settled amount**. Results: **Matched**, **Discrepancy** (with the difference), **Unsettled** (with days waiting; above the 14-day threshold it is highlighted). Settlement transactions with no matching order are listed too. | Decided 2026-12-16 (Q13) |
| Q-REC-3 | **Amount the platform owes for an order** = revenue (goods after seller discounts) − platform fees − platform-withheld VAT − platform-withheld personal income tax. The fee and tax lines are the T-26 cost lines (Q-PRF-2): actual once settled, otherwise estimated. | Decided 2026-12-16 |
| Q-REC-4 | **Overview per shop and period:** four figures, **Amount owed**, **Unsettled**, **Settled** and **Discrepancy**, each with an order count and an amount, defined in the card formulas below (from the reference definitions the product owner shared). Each shop shows when its settlement file was last imported. The screen layout follows a reconciliation screen the product owner shared (below). | Decided 2026-12-16 |
| Q-REC-5 | **Detail list** with three tabs: **Discrepancy**, **Matched**, **Refunded returns**. The app creates no receipts, vouchers or accounting entries and has no 90-day limit; the period follows the period filter. | Decided 2026-12-16 |
| Q-REC-6 | **Match by order id, not by date.** Orders are filtered by creation date and settlements by settlement date; the two can fall in different periods (an order at the end of a period is often paid in the next). Reconciliation takes every transaction with the same order id, whatever its date: the first settlement, the refund to the buyer, refunded fees. Order ids are always text, never read as numbers (no rounding). In an order file with several product lines per order, an order-level total repeated on each line is counted once. | Decided 2026-12-16 (from the seller guides the product owner shared) |
| Q-REC-2 | **Out of scope:** matching platform payouts with bank deposits, and VAT invoice reconciliation. | Decided 2026-12-15, product owner |

Screen layout of the overview (from the reference screen the product owner shared on 2026-12-16, adapted to TopTop):

- **Filter bar:** shop multi-select (all shops by default) and the shared period filter (presets and a custom date range, Q-FND period rules). On the right, a help icon that explains how the amounts are computed, and a primary button **Import settlement file** that opens the import page with the settlement file kind picked. The reference screen pulls data from the platform; TopTop has no platform connection, so the button imports a file instead.
- **Four summary cards in one row:** Amount owed, Unsettled, Settled, Discrepancy. Each card shows its label, the amount and the order count, with a status icon and color from the theme status tokens (info, warning, success, danger); no hard-coded colors (`docs/design/ui-ux.md`).
- **Table by shop:** columns shop, amount owed, unsettled, settled, discrepancy, last import time. Each money cell shows the amount with the order count in small muted text under it. The shop name links to the detail list (Q-REC-5) filtered to that shop. Settlement transactions with no matching order (Q-REC-1) are shown in their shop's row under a separate line "Transactions without an order", so they are never hidden. On a phone the table becomes one card per shop.
- The card totals equal the sum of the table rows.

Card formulas. For each valid order of the period, `expected` is the amount owed (Q-REC-3) and `settled` is the sum of its settlement rows (Q-REC-1). An order is **unsettled** when it has no settlement row, and **settled** when it has at least one. A settled order **has a difference** when `expected − settled` is not 0 (Q-REC-1 result Discrepancy). So a difference order is also a settled order; Matched and Discrepancy orders together make up the settled orders.

| Card | Orders | Amount |
| --- | --- | --- |
| Amount owed | unsettled orders + settled orders | Unsettled amount + Settled amount + Discrepancy amount, which equals the sum of `expected` over every valid order |
| Unsettled | unsettled orders | sum of `expected` over unsettled orders |
| Settled | settled orders (Matched and Discrepancy) | sum of `settled` over settled orders |
| Discrepancy | settled orders with a difference | sum of `expected − settled` over those orders: positive when the platform paid less, negative when it paid more |

The same formulas give each row of the table by shop, so each card equals the sum of its column. Settlement transactions without an order are not in the four cards; they are listed on their own line (Q-REC-1).

Acceptance criteria:

- [ ] The fee check runs only on settled orders with configured rates; each flag shows expected fees, actual fees and the difference.
- [ ] Reconciliation sums every settlement row of an order; Matched, Discrepancy and Unsettled together equal the valid orders of the period.
- [ ] Settlement transactions without an order are listed separately, never dropped.
- [ ] The overview has a shop filter, the period filter, a help icon and an Import settlement file button that opens the import page with the settlement kind picked.
- [ ] Four summary cards (Amount owed, Unsettled, Settled, Discrepancy) each show an amount and an order count, and equal the sum of the table by shop.
- [ ] Card formulas, tested on sample data with matched, discrepancy and unsettled orders: Amount owed orders = unsettled + settled orders, amount = Unsettled + Settled + Discrepancy amounts = sum of `expected`; Unsettled = count and sum of `expected` of unsettled orders; Settled = count of settled orders (Matched and Discrepancy) and sum of `settled`; Discrepancy = count of settled orders with `expected − settled` not 0 and sum of `expected − settled`.
- [ ] The table by shop shows amount and order count in each money cell, the last settlement import time, and links each shop to its detail list.
- [ ] The detail list has the Discrepancy, Matched and Refunded returns tabs.
- [ ] Amount owed = revenue after seller discounts − platform fees − withheld VAT − withheld personal income tax, using the T-26 fee lines; tested on the sample data.
- [ ] Order ids are compared as text; an order with several lines is not counted more than once.
- [ ] No receipt, voucher or accounting entry is created.
