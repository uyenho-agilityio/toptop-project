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
| Q-FIN-4 | **Ads in the P&L:** M4 has no ads data (M5). The ads line shows **"not available yet"** with the reason "no ads data imported yet"; it is left out of the sums, and the profit lines below it are labelled **"before ads"** with a visible note (Q-PRF-11). Once M5 brings ads data for the period, the line fills in and the label goes away. | Decided 2026-12-16, product owner; replaces the earlier 0 VND rule |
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
| Q-FEE-3 | **Shipping lines.** `Phí vận chuyển của người bán` (seller shipping fee) equals the sum of the shipping parts in most rows (actual shipping, platform shipping discount, buyer shipping, return shipping, buyer shipping refunded, guarantee refund, failed-delivery subsidy, shipping subsidy): 275 of 327 rows in the sample. The fee check compares the seller shipping fee with the configured shipping rate per order, and flags a delivered order charged shipping above it. The estimated package weight column is empty in the real files, so a weight-difference check is not possible; the charged weight is shown on the flagged row for the Admin to check. Failed deliveries are not flagged here; their shipping loss is in the claim list (Q-CLM-5). | Decided 2026-12-16 (product owner: focus on platform-shipped TikTok Shop orders; checked on real files) |

### Settlement reconciliation per order (T-145 `settlerecon`, new)

| ID | Answer | Status |
| --- | --- | --- |
| Q-REC-1 | Group settlement transactions by order id (an order can have several rows; M2 keeps every row). For each valid order, compare the **expected amount** (Q-REC-3, or `Số tiền quyết toán ước tính` from the unsettled file) with the **settled amount**. Results: **Matched**, **Discrepancy** (with the difference), **Unsettled** (with days waiting since delivery; above the settlement-waiting threshold, default 21 days after delivery, it is highlighted). Settlement transactions with no matching order are listed too. | Decided 2026-12-16 (Q13) |
| Q-REC-9 | **Statuses shown per order.** **Matched**: the sum of all settlement rows equals `expected`. **Matched after adjustment**: the same, but the order has more than one settlement row (for example a return refund and a fee refund after the first settlement); counted as Matched in the cards, labelled in the list. **Pending settlement**: a valid order with no settlement row yet; it is never a Discrepancy, it shows the expected settlement date from the unsettled file when imported, and it is flagged **Needs a check** once that date has passed (or, with no date, after the settlement-waiting threshold: 21 days after delivery by default). **Discrepancy**: settled, and the sum of all rows differs from `expected`. The status is computed again on every import, so a pending order moves to Matched or Discrepancy when its settlement arrives. `expected` always includes the order's returns and refunds; a fee refund is counted only when a settlement row shows it, never assumed. | Decided 2026-12-16 (worked examples the product owner shared) |
| Q-REC-10 | **Evidence for each Discrepancy.** The detail of a Discrepancy order shows, read-only: the order id (text); every settlement row of the order with its `ID đơn hàng/điều chỉnh`, transaction type and settlement time (the file has no separate transaction id); the period filter in use; for each file the row came from (order, settlement, unsettled) its file name and import time, linked to the import history; `expected`, the amount paid and the difference, broken down by line (revenue, platform fees, withheld VAT, withheld personal income tax, refunds) so the Admin sees which line differs. Export CSV (T-41) of the Discrepancy tab carries the same fields. **No new table:** every field is already stored, since each settlement row keeps its `import_id` (file name and import time on `import_batch`) and its `raw` columns, and an unsettled row is marked `replaced`, not deleted, when its settlement arrives, so the platform's estimate stays as evidence. | Decided 2026-12-16 (product owner) |
| Q-REC-11 | **Reconcile once per order, then analyse.** Reconciliation runs per order id, never per sales channel or per SKU line, so an order whose SKU appears in several performance reports (video cart, livestream pin, affiliate) is counted once. Sales and marketing analysis read the reconciled order afterwards. When a difference sits on one SKU line, the detail shows the order's SKU ids and the seller SKU mapped in the catalog (M3, T-65), so the Admin can check the SKU used when the product was listed. | Decided 2026-12-16 (product owner) |
| Q-REC-12 | **Not duplicated here:** profit per order (amount settled minus cost of goods, packaging and allocated ads; without ads data the result is profit "before ads", Q-PRF-11) comes from the profit engine (`m4-profit-engine.md`); affiliate commission and withheld taxes are T-26 fee lines already inside the settled amount, so they are never subtracted twice. **Out of MVP:** matching withdrawals (the settlement file's `Lịch sử rút tiền` sheet, not imported) with bank statements, with separate settled, withdrawn and business-cost columns; it fits M6 cash flow later (Q-REC-2). | Decided 2026-12-16 (product owner) |
| Q-REC-13 | **COD and platform-shipped orders (checked on real files 2026-12-16, counts only).** COD and prepaid orders settle the same way: one settlement per order through the platform, the same columns, settled 13 to 18 days after delivery (median 14), so the default waiting threshold is 21 days after delivery, editable (Q-THR-1). Which orders are reconciled: every valid order, plus every cancelled or returned order that has a non-zero settlement row. **Cancelled before shipping:** some get a settlement row of 0 (in the sample, 17 of 55 buyer cancels; sometimes a buyer shipping charge and its refund that net to 0); such rows are not a discrepancy and are not counted in the cards; they are listed under the order as "0, cancelled". **Failed COD delivery:** revenue 0 and a negative settlement (the shop pays shipping), spread over several rows per order (seller shipping fee, guarantee program refund, failed-delivery subsidy, SFR fee); `expected` is negative too (− net shipping after the refunds), and the order is matched by summing all its rows (Q-REC-9). Negative amounts are shown with a minus sign, never hidden. The payment filter (Q-OUT-6) applies to the overview and the detail. | Decided 2026-12-16 (product owner: focus on platform-shipped TikTok Shop orders; checked on real files) |
| Q-REC-3 | **Amount the platform owes for an order** = revenue (goods after seller discounts) − platform fees − platform-withheld VAT − platform-withheld personal income tax. The fee and tax lines are the T-26 cost lines (Q-PRF-2): actual once settled, otherwise estimated. | Decided 2026-12-16 |
| Q-REC-4 | **Overview per shop and period:** four figures, **Amount owed**, **Unsettled**, **Settled** and **Discrepancy**, each with an order count and an amount, defined in the card formulas below (from the reference definitions the product owner shared). Each shop shows when its settlement file was last imported. The screen layout follows a reconciliation screen the product owner shared (below). | Decided 2026-12-16 |
| Q-REC-5 | **Detail list** with two top tabs, **Settled** and **Unsettled**; under Settled, three sub-tabs **Discrepancy**, **Matched**, **Refunded returns**. Layout and columns below. The app creates no receipts, vouchers or accounting entries, has no 90-day limit and no "reconciling / reconciled" status; the period follows the period filter. | Decided 2026-12-16 |
| Q-REC-7 | **Platform-withheld taxes are shown per order.** The settlement file and the unsettled file both have `Thuế GTGT do TikTok Shop khấu trừ` (VAT) and `Thuế TNCN do TikTok Shop khấu trừ` (personal income tax) columns (checked on the real files 2026-12-16, column names only). `Tổng phí` in the file already includes these two taxes, so the platform fee shown is `Tổng phí` minus the two tax columns, and the taxes are shown in their own columns. They are the T-26 cost lines "withheld VAT" and "withheld personal income tax" (Q-PRF-2): actual from the settlement file, estimated otherwise. The file stores fees and taxes as negative numbers; the screen shows them as positive amounts deducted. | Decided 2026-12-16 |
| Q-REC-8 | **A missing tax column** (the platform changes its export, or a shop is not withheld): the import still accepts the file (the tax columns are optional), the tax cells show "—", the platform fee is `Tổng phí` as a whole, and a note on the screen says taxes are not separated for those orders. Amount owed is unchanged, because `Tổng phí` already includes the taxes. | Decided 2026-12-16 |
| Q-REC-6 | **Match by order id, not by date.** Orders are filtered by creation date and settlements by settlement date; the two can fall in different periods (an order at the end of a period is often paid in the next). Reconciliation takes every transaction with the same order id, whatever its date: the first settlement, the refund to the buyer, refunded fees. Order ids are always text, never read as numbers (no rounding). In an order file with several product lines per order, an order-level total repeated on each line is counted once. | Decided 2026-12-16 (from the seller guides the product owner shared) |
| Q-REC-2 | **Out of scope:** matching platform payouts with bank deposits, and VAT invoice reconciliation. | Decided 2026-12-15, product owner |

Screen layout of the overview (from the reference screen the product owner shared on 2026-12-16, adapted to TopTop):

- **Filter bar:** shop multi-select (all shops by default) and the shared period filter (presets and a custom date range, Q-FND period rules). On the right, a help icon that explains how the amounts are computed, and a primary button **Import settlement file** that opens the import page with the settlement file kind picked. The reference screen pulls data from the platform; TopTop has no platform connection, so the button imports a file instead.
- **Four summary cards in one row:** Amount owed, Unsettled, Settled, Discrepancy. Each card shows its label, the amount and the order count, with a status icon and color from the theme status tokens (info, warning, success, danger); no hard-coded colors (`docs/design/ui-ux.md`).
- **Table by shop:** columns shop, amount owed, unsettled, settled, discrepancy, last import time. Each money cell shows the amount with the order count in small muted text under it. The shop name links to the detail list (Q-REC-5) filtered to that shop. Settlement transactions with no matching order (Q-REC-1) are shown in their shop's row under a separate line "Transactions without an order", so they are never hidden. On a phone the table becomes one card per shop.
- The card totals equal the sum of the table rows.

Detail view (from the reference screens the product owner shared on 2026-12-16, adapted to TopTop):

- **Opened from the table by shop:** the shop name, or a "View detail" button on its row, opens a wide dialog "Reconciliation detail" (full screen on a phone). Its header has the shop picker and the period filter, prefilled from the overview, and the same four cards for that shop and period.
- **Tabs:** Settled (sub-tabs Discrepancy, Matched, Refunded returns) and Unsettled. A search box finds an order by order id.
- **Table columns**, one row per order (Q-REC-6), amounts in VND:

| Column | Source |
| --- | --- |
| Order ID | `ID đơn hàng/điều chỉnh` (text); TopTop has no second system id |
| Revenue | `Tổng doanh thu`: goods after seller discounts, minus refunds |
| Buyer paid | `Khách thanh toán` |
| Platform fees | `Tổng phí` minus the two tax columns (Q-REC-7) |
| VAT withheld | `Thuế GTGT do TikTok Shop khấu trừ` |
| Personal income tax withheld | `Thuế TNCN do TikTok Shop khấu trừ` |
| Amount owed | `expected` = Revenue − Platform fees − VAT withheld − Personal income tax withheld (Q-REC-3) |
| Platform paid | sum of `Tổng số tiền quyết toán` over the order's settlement rows; "—" on the Unsettled tab |
| Difference | Amount owed − Platform paid; Discrepancy tab only |

  On the Unsettled tab the fee and tax columns come from the unsettled file when it was imported, otherwise from the T-26 estimates, marked "estimated".
- **Empty state:** "No data for this period". **Footer:** a Close button and Export CSV (T-41). There is no voucher or accounting action.

Data needed: the order file of the period (which orders exist and which are valid) and the settlement file (what was paid). The unsettled file is optional: when imported it gives the platform's own expected amount for each unsettled order. All three are TikTok Shop files that M2 already imports; Shopee follows its own format ticket.

Card formulas. For each valid order of the period, `expected` is the amount owed (Q-REC-3, as estimated before settlement: the unsettled file's `Số tiền quyết toán ước tính` when it was imported, otherwise the order revenue minus the estimated fees and taxes from the T-26 rates) and `settled` is the sum of its settlement rows (Q-REC-1). An order is **unsettled** when it has no settlement row, and **settled** when it has at least one. A settled order **has a difference** when `expected − settled` is not 0 (Q-REC-1 result Discrepancy). So a difference order is also a settled order; Matched and Discrepancy orders together make up the settled orders.

| Card | Orders | Amount |
| --- | --- | --- |
| Amount owed | unsettled orders + settled orders | Unsettled amount + Settled amount + Discrepancy amount, which equals the sum of `expected` over every valid order |
| Unsettled | unsettled orders | sum of `expected` over unsettled orders |
| Settled | settled orders (Matched and Discrepancy) | sum of `settled` over settled orders |
| Discrepancy | settled orders with a difference | sum of `expected − settled` over those orders: positive when the platform paid less, negative when it paid more |

Inside the settlement file, `Tổng doanh thu` + `Tổng phí` always equals `Tổng số tiền quyết toán` (true on every row of the real file), so the file cannot disagree with itself; a discrepancy is the gap between what was expected before settlement and what the platform paid. The same formulas give each row of the table by shop, so each card equals the sum of its column. Settlement transactions without an order are not in the four cards; they are listed on their own line (Q-REC-1).

Acceptance criteria:

- [ ] The fee check runs only on settled orders with configured rates; each flag shows expected fees, actual fees and the difference.
- [ ] Reconciliation sums every settlement row of an order; Matched, Discrepancy and Unsettled together equal the valid orders of the period.
- [ ] Settlement transactions without an order are listed separately, never dropped.
- [ ] The overview has a shop filter, the period filter, a help icon and an Import settlement file button that opens the import page with the settlement kind picked.
- [ ] Four summary cards (Amount owed, Unsettled, Settled, Discrepancy) each show an amount and an order count, and equal the sum of the table by shop.
- [ ] Card formulas, tested on sample data with matched, discrepancy and unsettled orders: Amount owed orders = unsettled + settled orders, amount = Unsettled + Settled + Discrepancy amounts = sum of `expected`; Unsettled = count and sum of `expected` of unsettled orders; Settled = count of settled orders (Matched and Discrepancy) and sum of `settled`; Discrepancy = count of settled orders with `expected − settled` not 0 and sum of `expected − settled`.
- [ ] The table by shop shows amount and order count in each money cell, the last settlement import time, and links each shop to its detail list.
- [ ] The detail dialog opens from a shop row with that shop and period, shows the four cards, the Settled tab (Discrepancy, Matched, Refunded returns) and the Unsettled tab, an order id search and the empty state.
- [ ] The detail table has the columns Order ID, Revenue, Buyer paid, Platform fees, VAT withheld, Personal income tax withheld, Amount owed, Platform paid and (Discrepancy tab) Difference, read from the columns listed in the spec.
- [ ] Platform fees = `Tổng phí` minus the two withheld tax columns; taxes are shown as positive amounts; a file without a tax column still imports, shows "—" for the tax and keeps Amount owed unchanged.
- [ ] Amount owed = revenue after seller discounts − platform fees − withheld VAT − withheld personal income tax, using the T-26 fee lines; tested on the sample data.
- [ ] Order ids are compared as text; an order with several lines is not counted more than once.
- [ ] No receipt, voucher or accounting entry is created.
- [ ] A Discrepancy order shows its order id, every settlement row (id, type, settlement time), the period filter, the file name and import time of each source file, and `expected`, paid and difference broken down by line; the Discrepancy CSV export has the same fields; no new table is added.
- [ ] An order whose SKU appears in several sales channels is reconciled and counted once; a SKU-line difference shows the order's SKU ids and the mapped seller SKU.
- [ ] A buyer cancel before shipping with a settlement row of 0 is not a discrepancy and not in the cards; a failed COD delivery with a negative settlement over several rows is Matched when its rows sum to its negative `expected`; the payment filter splits COD and Prepaid.
- [ ] An unsettled order is flagged Needs a check 21 days after delivery by default (threshold editable), or after its expected settlement date when known.
- [ ] The fee check flags a delivered order whose seller shipping fee is above the configured shipping rate, showing the charged weight; failed deliveries are not flagged by the fee check.
- [ ] Worked examples pass as tests (fees net of refunds; amounts in VND):
  - **DS-01:** expected 200,000 revenue − 30,000 fees = 170,000; one settlement row of 170,000; difference 0; status Matched.
  - **DS-02:** order of 300,000; first settlement 260,000 (fees 40,000); then a return refund of −50,000 and a fee refund of +4,000 on later rows (net −46,000); `expected` after the return = 250,000 − 36,000 = 214,000; settled = 260,000 − 46,000 = 214,000; status Matched after adjustment. Taking only the first row would show a false 46,000 difference: the test proves every row of the order id is summed.
  - **DS-03:** delivered order, 125,000 expected in the unsettled file, no settlement row at the end of the period; status Pending settlement with its expected date, not Discrepancy; after the expected date it is flagged Needs a check.
  - **Totals tie:** the settlement rows of the period (+170,000 +260,000 −46,000 = 384,000) equal the sum of settled amounts per order (170,000 + 214,000) plus the transactions without an order (0 here); the pending 125,000 is shown only in the Unsettled card. Shop-level adjustments with no order id appear on their own line, never inside an order.
