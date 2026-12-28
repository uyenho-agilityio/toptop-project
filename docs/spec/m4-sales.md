# Spec: M4 Sales (Order Outcomes, Overview, Trend, Dimensions, Provinces, ABC, Matrix, Order List, Claims)

**Tickets:** T-139 `orderoutcome` (new), T-48 `salesov`, T-49 `salestrend`, T-50 `salesdim`, T-51 `salestop`, T-52 `salesslow`, T-53 `salesprob`, T-140 `salesprovince` (new), T-141 `salesabc` (new), T-142 `salesmatrix` (new, P2), T-143 `claimlist` (new), T-54 `orderlist`, T-55 `orderdetail`, T-41 `export` (Sales part)
**Milestone:** M4
**Status:** Approved by the product owner on 2026-12-16. The outcome mapping (Q-OUT-3) was checked on a real TikTok Shop order file with failed deliveries and a return on 2026-12-16. New tickets T-139 to T-145 are added at the end of the Build Plan.

**Column names:** written in English by their meaning. The exact headers of the platform files (the Vietnamese export of TikTok Shop Vietnam) live only in `src/constants/import-format.ts`.

## Decisions

| ID | Answer | Status |
| --- | --- | --- |
| Q-OUT-1 | **Ticket `orderoutcome` (P0, before `salesov`).** `sales_order` gains `substatus`, `cancel_return_type`, `cancelled_by`, `cancel_reason`, `recipient_province` and `outcome`, added by a new migration (existing migrations are never edited). The province may be kept (Q-IMP-10); district, commune and address are still dropped. | Decided 2026-12-16 |
| Q-OUT-2 | **Four outcomes** for each cancelled or returned order: **Buyer cancel**, **Seller cancel**, **Failed delivery**, **Return/refund**. An order that cannot be placed (missing column, unknown value) is **Unclassified**, shown on its own, never guessed. A valid order has `outcome = valid`. | Decided 2026-12-16 |
| Q-OUT-3 | **Classification rules** ("Classification rules" below), written as per-platform mapping tables in `src/constants`, like `TIKTOK_ORDER_STATUS_TEXT`. An unknown value does not refuse the file (unlike an unknown order status): the order becomes Unclassified and the import page reports how many orders are unclassified. | Decided 2026-12-16; the value list waits for a file with returns and failed deliveries (Q3) |
| Q-OUT-4 | **Imported TikTok Shop orders are not re-imported.** The TikTok Shop order file already has `Order Substatus`, `Cancelation/Return Type`, `Cancel By`, `Cancel Reason` and `Province`, and M2 stored the header values in `raw` of `order_line` (only the buyer columns are dropped); `sales_order` has no `raw` filled by the import. The migration fills the new columns from the `raw` of each order's first `order_line` for existing orders. Manually entered orders have no `raw`: the Admin picks the outcome when entering or editing an order; older ones stay Unclassified. | Decided 2026-12-16 (Q1) |
| Q-OUT-5 | **Shopee later, TikTok Shop first.** The app has no Shopee order file format yet; once a real file is available, the Shopee order format and its outcome mapping get their own ticket. Until then, outcome figures for Shopee shops show "not available yet". | Decided 2026-12-16 (Q2) |
| Q-OUT-6 | **Payment method.** The TikTok Shop order file has a `Payment Method` column (not a buyer column, kept in `raw`). `orderoutcome` also stores `payment_method` as **COD** (the cash-on-delivery value) or **Prepaid** (any other value: e-wallet, card, PayLater, TikTok Shop balance), filled from `raw` by the same migration. The wordings live in `src/constants`; an unknown wording counts as Prepaid only if it is not empty, otherwise Unknown. Sales, `salesprovince`, `claimlist` and `settlerecon` get a payment filter (All, COD, Prepaid), and the failed-delivery rate is shown for COD and Prepaid separately. Only platform-shipped orders are in scope; orders shipped by the shop's own carrier (carrier COD statements) are out of scope. | Decided 2026-12-16 (product owner: focus on platform-shipped TikTok Shop orders; checked on real files) |
| Q-SAL-1 | **Sales overview:** gross sales and net revenue, total, completed, cancelled and returned orders; average order value; completion, cancellation and return rates (Prototype `calc()`). Plus: order count and rate for each of the four outcomes. | Decided 2026-12-16 |
| Q-SAL-2 | **Trend:** chart by day, week or month with the previous period, read from `daily_metric`. The month view covers up to the last **12 months** (one point per month), so the owner sees the yearly trend; the snapshot keeps every day (Q-PRF-10), so no extra storage is needed. | Decided (Build Plan); 12-month view added 2026-12-16 |
| Q-SAL-3 | **Net revenue change decomposition** between the current and the previous period into four parts that **add up exactly to the total change**: (1) number of orders placed, (2) average order value, (3) cancellations, (4) returns. See "Revenue decomposition". Rounding: the first three parts are rounded to whole VND and the last takes the remainder, so the total is exact. | Decided 2026-12-16 |
| Q-SAL-4 | **Net profit per SKU** = SKU net revenue − platform fee − transaction fee − shipping − packaging − affiliate − cost of goods − **the SKU's return costs** − ad spend attributable to the SKU (when the ads file names the product, M5; otherwise "not available yet", and the SKU net profit is labelled "before ads", Q-PRF-11). Fixed expenses are not allocated to SKUs. Margin = net profit / net revenue. | Decided 2026-12-16 |
| Q-SAL-5 | **Platform comparison table:** one column per platform: net revenue, orders, average order value, cancel, return and failed-delivery rates, platform fees / revenue, cost of goods / revenue, contribution profit and margin. Shown only when the Business sells on two or more platforms. | Decided 2026-12-16 |
| Q-SAL-6 | **By province (`salesprovince`):** each province shows order count, failed-delivery rate, return rate and return cost. A province with fewer than 20 orders in the period is greyed out, marked "little data" and not ranked. **Province names are mapped to the 34 provincial units in force since 2025-07-01** with a mapping table in `src/constants` ("Province table" below); a name not in the table is shown as written. | Decided 2026-12-16 (Q8) |
| Q-SAL-7 | **ABC classification (`salesabc`):** SKUs sorted by net revenue in the period, descending, and accumulated: A up to the first 80%, B the next 15%, C the last 5% (thresholds in the thresholds table, Q-THR-1; editable once `setthr` ships in M5). A SKU that crosses a boundary goes to the higher group. Suggested action: A **push** (keep stock, favour in ads), B **discount** or promote, C **stop** (or **clear out** when stock is left). The period is at least 30 days; a shorter selected period uses the last 30 days and says so. | Decided 2026-12-16 (Q6, Q7) |
| Q-SAL-8 | **Growth and margin matrix (`salesmatrix`, P2):** one dot per SKU; x = revenue growth against the previous period, y = SKU net margin, size = revenue. Split lines: 0% growth and the margin target (default 10%). Quadrants: Star (growing, high margin), Cash cow (not growing, high margin), Question mark (growing, low margin), Review (not growing, low margin). SKUs without cost are not plotted and are listed under the chart. | Decided 2026-12-16 |
| Q-SAL-9 | **Slow-selling and problem products:** as the Build Plan, with thresholds from the thresholds table. "High cancel or return" names the main outcome (for example "mostly failed delivery"). | Decided 2026-12-16 |
| Q-SAL-10 | **Order list** paginated from the start (page and page size in the URL, sliced on the server); columns as the Build Plan plus Outcome and Province. **Order detail** shows substatus, cancel or return type, who cancelled, the reason and the order's costs (actual or estimated). | Decided 2026-12-16 |
| Q-SAL-11 | **Needs-attention strip on the Sales overview (T-48).** Four cards above the metric cards, each with a count and an amount, each opening its list already filtered: (1) **Can be claimed**: return/refund and failed-delivery orders inside the response window and not yet marked claimed, opens the claim list (T-143); (2) **Due within 2 days**: the same orders with less than 2 days left, shown first, opens the claim list (T-143); (3) **Reconciliation mismatch**: discrepancies of the latest settlement period, opens the reconciliation (T-145) for that period; (4) **System cancelled**: orders with cancelled by = System, opens the order list (T-54) filtered. The strip shows counts only, never the order rows, and is hidden when all four counts are 0. | Decided 2026-12-16 (product owner approved the update) |
| Q-SAL-12 | **Sales page tabs.** The Sales page has four tabs, chosen with `?view=overview|products|customers|orders` (the same `view` param as Inventory and Suppliers), not one long scroll. **Overview** (default): the Overview cards and the needs-attention strip. **Products**: top, slow-selling, problem products and the ABC list, each in its own card. **Customers**: the repeat-rate cohort (T-150). **Orders**: the order list. Each tab link keeps the period, `from`, `to`, `platform` and `shop` of the URL and drops the list params of other tabs. The needs-attention card opens the Orders tab. Only the open tab loads its data. Built in ticket T-150 with the shared `Tabs` row, not a separate ticket. | Decided 2026-12-28 (product owner) |

## Classification rules (first version, waiting for real data)

Applied in order; the first rule that matches wins:

| # | Condition | Outcome |
| --- | --- | --- |
| 1 | The cancel or return type is a return or refund (TikTok Shop `Cancelation/Return Type` in the Return/Refund group) | Return/refund |
| 2 | The order was cancelled after it was handed to the carrier (it has a shipped time), or its substatus says delivery failed or returned to the seller | Failed delivery |
| 3 | Cancelled, and the buyer cancelled it | Buyer cancel |
| 4 | Cancelled, and the seller cancelled it | Seller cancel |
| 5 | Cancelled by the system: the buyer did not pay → Buyer cancel; the seller shipped late or was out of stock → Seller cancel; any other reason → Unclassified | by reason |
| 6 | Anything else | Unclassified |

**Checked:** the sample TikTok Shop order file (2026-12-07) has all the columns above, but only buyer cancellations. A second real file (two months, checked 2026-12-16, counts only) adds the missing cases: failed deliveries appear as `Cancelation/Return Type` = `Cancel`, `Cancel By` = `System`, a shipped time and the reason "package delivery failed", which rule 2 classifies as Failed delivery; a return appears as `Return/Refund` with a shipped time. Seller cancellations (`Cancel By` = `Seller`: out of stock, pricing error) and buyer cancellations are all before shipping. In that file 96% of orders are COD, and every failed delivery is a COD order. TikTok Shop's public documentation describes these columns only in general terms (a cancellation can be started by the seller, the system or platform operations). The final mapping is written from a real file with every case.

## Province table (Q-SAL-6)

The 34 provincial units in force since 2025-07-01 (28 provinces, 6 cities), each with the former provinces (63) merged into it. This table becomes a mapping constant in `src/constants` when `salesprovince` is built. Names are matched ignoring case, accents and the prefixes "Tỉnh", "Thành phố" and "TP." (the same matching as column headers in Q-IMP-6). Source: a summary article in the Lâm Đồng newspaper (baolamdong.vn, 2025-10-07); check it against the official resolution before coding.

| New unit | Former provinces |
| --- | --- |
| Thành phố Hà Nội | Hà Nội |
| Thành phố Huế | Thừa Thiên Huế |
| Thành phố Hải Phòng | Hải Phòng, Hải Dương |
| Thành phố Đà Nẵng | Đà Nẵng, Quảng Nam |
| Thành phố Hồ Chí Minh | Hồ Chí Minh, Bình Dương, Bà Rịa - Vũng Tàu |
| Thành phố Cần Thơ | Cần Thơ, Sóc Trăng, Hậu Giang |
| Lai Châu | Lai Châu |
| Điện Biên | Điện Biên |
| Sơn La | Sơn La |
| Lạng Sơn | Lạng Sơn |
| Quảng Ninh | Quảng Ninh |
| Thanh Hóa | Thanh Hóa |
| Nghệ An | Nghệ An |
| Hà Tĩnh | Hà Tĩnh |
| Cao Bằng | Cao Bằng |
| Tuyên Quang | Tuyên Quang, Hà Giang |
| Lào Cai | Lào Cai, Yên Bái |
| Thái Nguyên | Thái Nguyên, Bắc Kạn |
| Phú Thọ | Phú Thọ, Vĩnh Phúc, Hòa Bình |
| Bắc Ninh | Bắc Ninh, Bắc Giang |
| Hưng Yên | Hưng Yên, Thái Bình |
| Ninh Bình | Ninh Bình, Hà Nam, Nam Định |
| Quảng Trị | Quảng Trị, Quảng Bình |
| Quảng Ngãi | Quảng Ngãi, Kon Tum |
| Gia Lai | Gia Lai, Bình Định |
| Khánh Hòa | Khánh Hòa, Ninh Thuận |
| Lâm Đồng | Lâm Đồng, Đắk Nông, Bình Thuận |
| Đắk Lắk | Đắk Lắk, Phú Yên |
| Đồng Nai | Đồng Nai, Bình Phước |
| Tây Ninh | Tây Ninh, Long An |
| Vĩnh Long | Vĩnh Long, Bến Tre, Trà Vinh |
| Đồng Tháp | Đồng Tháp, Tiền Giang |
| Cà Mau | Cà Mau, Bạc Liêu |
| An Giang | An Giang, Kiên Giang |

## Revenue decomposition (Q-SAL-3)

For each period: `N` orders placed, `A` average value over all placed orders (total placed value / N), `C` cancelled value, `R` returned value. Net revenue `= N × A − C − R`.

- Orders part = (N₁ − N₀) × A₀
- Average order value part = (A₁ − A₀) × N₁
- Cancellations part = −(C₁ − C₀)
- Returns part = −(R₁ − R₀)

The four parts add up exactly to net revenue₁ − net revenue₀ (an algebraic identity; tested with the sample data and random data). Cancellations can be split further by the four outcomes in the detail.

## Edge cases

- No orders in the previous period: the orders part equals the whole change.
- An order without a province (manual entry, file without the column): goes to "Province unknown".
- A SKU with zero or negative net revenue in the period: not in ABC, listed separately.
- Only one SKU: group A.
- A partial return (some lines): the order's outcome is Return/refund; revenue and return cost follow the returned quantity per line (column `Sku Quantity of return`, already read in M3).

## Acceptance criteria

- [ ] The migration adds the outcome columns and fills them from `raw` for imported TikTok Shop orders; no existing migration is edited.
- [ ] Each cancelled or returned order has exactly one of the four outcomes or Unclassified; each rule has a test.
- [ ] The four decomposition parts add up exactly to the total change in net revenue, including after rounding.
- [ ] SKU net profit subtracts return costs and matches the sample data.
- [ ] The trend month view shows up to 12 months, one point per month, matching the engine.
- [ ] The platform comparison table shows only with two or more platforms.
- [ ] Province rates are correct; old and new province names map to the 34 units; provinces with little data are not ranked.
- [ ] ABC accumulates correctly at the 80/95/100 boundaries; thresholds are read from the thresholds table.
- [ ] The order list is paginated on the server; a User without Sales permission gets 403.

## Claim list for returns and failed deliveries (T-143 `claimlist`, new)

Uses only imported data (the order file, through `orderoutcome`). No new file is needed.

| ID | Answer | Status |
| --- | --- | --- |
| Q-CLM-1 | A list of orders with outcome **Return/refund** or **Failed delivery**, each with order id, platform and shop, SKU, value, reason, the start of the claim window, the **time left to claim** (countdown) and a **Claimed / Not claimed** flag. Sorted by the nearest deadline. | Decided 2026-12-16 |
| Q-CLM-2 | **The claim deadline is a per-platform setting**, never hard-coded, counted from when the shop receives the returned goods (or, without that time, from when the order became cancelled or returned). Seller guides say the window is usually only **24 to 48 hours after the return arrives** and recommend checking daily or every 2 to 3 days; the platforms have not confirmed the figure, so M4 prefills **24 hours** (the safe end) in the thresholds table and the Admin can change it. Seller Center shows the same 24 hours as a response window on its returns page, so the app labels the setting **Response window** (Q-CLM-9). | Decided 2026-12-16 (Q11) |
| Q-CLM-3 | The Admin marks an order as claimed (with a date and an optional note); the change goes to the change log. Users with Sales permission view only. The app does not file claims with the platform. | Decided 2026-12-16 |
| Q-CLM-5 | **Failed COD deliveries:** the buyer pays nothing, and the settlement charges the shop the shipping (several rows per order: seller shipping fee, guarantee program refund, failed-delivery subsidy, SFR service fee). Each claim row shows the **net shipping loss** after these refunds, so the Admin sees which claims are still worth filing; before settlement the loss is estimated and labelled so. | Decided 2026-12-16 (product owner: focus on platform-shipped TikTok Shop orders; checked on real files) |
| Q-CLM-6 | The claimed flag is stored in the `order_check` table (state `claimed`) that settlement reconciliation also uses (Q-REC-16), so an order claimed here shows as claimed in reconciliation, and the reverse. | Decided 2026-12-16 (product owner: the four common gaps on TikTok Shop and COD; columns checked on real files, names only) |
| Q-CLM-4 | The "claim deadline close" alert is a rule of the alert engine (M5/M6) that reuses the same condition; M4 only shows how many orders are close to their deadline on the Sales page. | Decided 2026-12-16 |
| Q-CLM-7 | **Claim message per order.** For each selected order the app writes one message for TikTok Shop support from the order's own data only: order ID, shop name, shipped or returned date, value, the reason on the order, and for a failed COD delivery the net shipping loss. Two templates for now: **Failed delivery** and **Return/refund**. A field with no value is left out, never guessed. The text is copied to the clipboard; the app never sends it. Before copying, the user ticks three checks: the order ID, the value and date, and the reason. The wording lives in `src/i18n/messages` (vi), one template per case, and is refined later per case. Users with Sales permission can generate; only the Admin marks claimed (Q-CLM-3). | Decided 2026-12-16 (product owner: wording refined per case later) |
| Q-CLM-8 | **The claim list follows Seller Center.** Its tabs are **Needs your action**, **Claimable** and **Claimed**, its filter chips are **Return/refund** and **Failed delivery**, and it searches by order ID. Checked on the Seller Center returns page on 2026-12-16 (screen). | Decided 2026-12-16 |
| Q-CLM-9 | **Channel and label.** Until a real case is checked, the message goes to TikTok Shop support by live chat, one order per message. The Seller Center appeal route (Orders → Manage Returns) may be the real channel; if so, only where the text is pasted changes, not the text. The deadline setting is labelled **Response window**, the same word Seller Center uses. | Decided 2026-12-16 (channel to confirm on a real case) |
| Q-CLM-10 | **Alert on settlement import (M4 in app, M6 by Telegram).** When a settlement file is imported, the app checks the new period once. If it finds a mismatch or an order due within 2 days, it shows a warning Alert at the top of the Business pages, as Q-CON-6, naming the counts and linking to the lists. Telegram and email delivery belong to the alert engine (M6, `alertsys`); a Telegram message carries counts and order IDs only, never buyer data. | Decided 2026-12-16 (product owner approved the update) |

Acceptance criteria:

- [ ] The list holds only Return/refund and Failed delivery orders, follows the period and filters, and is paginated on the server.
- [ ] Time left is computed from the per-platform deadline in the thresholds table (24 hours by default).
- [ ] Only the Admin can mark an order as claimed (UI and API), and the change is in the change log.
- [ ] The claim message is built from the order's own data only, with no buyer field, and a field with no value is left out (Q-CLM-7).
- [ ] The three checks must be ticked before the message can be copied; copying never sends anything (Q-CLM-7).
- [ ] The list tabs and search match Seller Center (Q-CLM-8).
