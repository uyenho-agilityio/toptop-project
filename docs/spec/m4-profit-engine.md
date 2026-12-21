# Spec: M4 Profit Engine (Fees, Cost of Goods, Allocation, Return Costs, Thresholds, Daily Snapshot)

**Tickets:** T-26 `costs`, T-27 `cogs`, T-28 `alloc`, T-44 `ovtrend` (snapshot table)
**Milestone:** M4
**Status:** Approved by the product owner on 2026-12-16.

## Decisions

| ID | Answer | Status |
| --- | --- | --- |
| Q-PRF-1 | **One engine, code computes everything.** The M1 metrics engine (T-25) gains cost and profit. Every screen, report, alert and AI answer reads from it. AI never calculates a number. | Decided (Build Plan, Data rules) |
| Q-PRF-2 | **Actual first, estimated otherwise.** For each order, platform fee, transaction fee, shipping, affiliate commission and platform-withheld tax come from the settlement file (`settlement_line`) and the affiliate file (`affiliate_line`) when they exist. Until the order is settled, the rates the Admin configured per platform are used. Each amount is labelled `actual` or `estimated`, and an estimate is replaced by the actual figure once the order is settled. | Decided 2026-12-16 |
| Q-PRF-3 | **Estimate rates per platform**, entered by the Admin in Finance > Cost settings and editable at any time. The platform fees can be entered either as **one total fee rate** (% of order value, for example a seller who only knows "fees are about 21%") or **split** into platform fee (%), transaction fee (% plus a fixed amount per order) and other fees (%); the split, when entered, wins. Seller-paid shipping and packaging are amounts per order. **No defaults are pre-filled:** until a rate is entered, that line is "not available yet" and so is the profit of unsettled orders. Every change is logged and recomputes unsettled orders (Q-PRF-9). | Decided 2026-12-16 (Q5; total-rate option added by the product owner) |
| Q-PRF-4 | **Cost of goods = the cost of each unit as it leaves stock.** A lot-tracked item costs each unit at its lot's unit cost (Q-ANL-1, M3), lots leave soonest to expire first (T-68), and the cost is read from `stock_ledger`, never recomputed. An item tracked by quantity only costs the weighted average at that moment (Q-ANL-1). The cost-method setting per Business has `lot_cost` as its first option; more options are added later by industry. Amended 2026-12-18 (T-27). An order not yet deducted from stock (for example a serial item waiting for its serials, T-136) uses the current average cost, labelled `estimated`. A platform SKU not linked to an inventory item, or an item without cost, has cost "not available yet", and so has the profit of that line (never 0). | Decided 2026-12-16 | Amended 2026-12-21 (T-156): before any receipt, an item with an estimated listing-price cost (P-VAL-5) uses that estimate, labelled `estimated`. "Not available yet" applies only when there is neither an estimate nor a receipt cost.
| Q-PRF-5 | **Return cost** of a return/refund or failed-delivery order = the **settlement total** (`Tổng số tiền quyết toán`) of the order's settled rows in the settlement file, summed over all of them; a negative total is a cost the Business bears. The fee, guarantee refund, failed-delivery subsidy and buyer-refund columns are not added one by one: they overlap in the file, and the total is what the Business actually receives. Plus the value of goods that come back Damaged (P-VAL-1). Only settled orders count: an order not yet settled is counted as not settled, never as 0, and its estimate is not shown. Goods that come back Sellable return their cost to stock and are not a cost. A buyer cancel before shipping has no return cost. In the settlement file, the refund to the buyer and refunded fees are separate transactions with the same order id; all of them are counted. | Decided 2026-12-16 (Q4); formula changed 2026-12-17 to the settlement total after checking the income files (T-140) |
| Q-PRF-6 | **Fixed-expense allocation** as the Prototype `fixedBetween()`: a monthly expense is spread evenly over the days of its month; a period gets the sum of its days. When filtering by platform or shop, the share is the filter's net revenue divided by the Business's net revenue for the same period. Other income and expenses are allocated the same way. Fixed expenses are **not** allocated to SKUs: SKU net profit stops at contribution profit (m4-sales, Q-SAL-4). | Decided 2026-12-16 (as the Prototype) |
| Q-PRF-7 | **A profit change is always an amount of money**, never a percentage (T-29). Applies to every M4 profit line. | Decided (M1) |
| Q-PRF-8 | **Daily snapshot** (`daily_metric`): one row per (Business, day, shop, SKU, order outcome) with order count, quantity, gross sales, discount, net revenue, each cost type (with its estimated part) and contribution profit. Days are in Vietnam time (Asia/Ho_Chi_Minh). The platform follows from the shop. Business, platform and shop totals are summed from this table, not stored separately. | Decided 2026-12-16 |
| Q-PRF-9 | **The snapshot is recomputed** for the affected days whenever its source changes: an order, settlement or affiliate import; an edit of fixed expenses, other income and expenses or estimate rates; a confirmed receipt (cost of goods). A nightly job recomputes the last 35 days as a safety net. The snapshot is a stored copy for fast reads and for M7; screens still get their numbers from the engine, and both must be equal (tested). | Decided 2026-12-16 |
| Q-PRF-10 | **Snapshot retention:** keep every row, never delete (the table is small: days × SKUs sold × outcomes). M7 needs at least 30 days. | Decided 2026-12-16 (Q9) |
| Q-PRF-11 | **Missing ads data is "not available yet", never 0.** When no ads data covers the period (M5 not built, or no ads file imported for that shop and period), the engine returns ad spend as not available, leaves it out of every sum, and marks each profit figure below it as **"before ads"**. Overview, Sales, Finance and the snapshot carry the mark, and screens show it as a label with a note. A real 0 (an ads file with no spend) is 0 and removes the mark. Affiliate commission is not ads: it comes from the settlement file (actual) or the affiliate file, so it is always subtracted when known. | Decided 2026-12-16, product owner; replaces the earlier 0 VND rule |
| Q-THR-1 | **Thresholds table.** M4 adds a per-Business thresholds table with the Build Plan `setthr` defaults (sharp revenue drop 30%, high cancel or return 10%, slow-selling rules, profit margin target 10%, settlement waiting 21 days after delivery (real files settle 13 to 18 days after delivery)) plus the M4 additions (ABC 80/15/5, fee-check tolerance, claim deadline per platform). Every rule reads from it. The screen to edit it stays in M5 (`setthr`). | Decided 2026-12-16 (Q6) |

## Sources

- Brief 4 (cards and the change rule), 7 (data sources, "not available yet").
- Prototype `PLAT`, `SHIP_COST`, `PACK_COST`, `perOrder()`, `calc()`, `daily()`, `fixedBetween()`.
- Plan: Data rules, tickets `costs`, `cogs`, `alloc`, `ovtrend`, `setthr`.
- Specs: `m2-import-entry.md` (`settlement_line`, `affiliate_line`, `raw`), `m3-suppliers.md` (Q-ANL-1, P-VAL-1).

## Behaviour

### Chain for one order

For each valid order (not cancelled, not returned; Q-ENG-4):

| Step | Formula | Source |
| --- | --- | --- |
| Order value | quantity × unit price − seller discount | `order_line` |
| Platform fee | actual: sum of the platform fees in the order's settlement; estimated: order value × platform fee rate | `settlement_line` / cost settings |
| Transaction fee | actual, or order value × rate + fixed amount per order | as above |
| Seller-paid shipping | actual, or the configured amount per order | as above |
| Affiliate commission | actual from `affiliate_line`; an order without affiliate has 0 (a real 0, not "not available yet") | `affiliate_line` |
| Packaging | configured amount per order (always estimated) | cost settings |
| Cost of goods | quantity out × average cost when it left stock | `stock_ledger` |
| Order contribution profit | order value − the lines above | |

A cancelled or returned order has no revenue; it carries only its return cost (Q-PRF-5), under its outcome (m4-sales, Q-OUT-2).

For an order with several lines, the actual fees of the order are split over its lines by line value; the remainder goes to the last line, so the total never drifts (same rounding as M3).

Platform-withheld tax is shown as its own line, exactly as the platform reports it; the app calculates no tax.

### Metrics the engine returns (added to M1)

Gross sales, discounts, cancelled revenue, returned revenue, net revenue, cost of goods, gross profit, each variable cost, return cost, contribution profit, allocated fixed expenses, operating profit, other income, other expenses, profit before tax, margin, average order value, completion, cancellation and return rates; split by platform, shop, SKU and order outcome. Each money metric has an `actual` and an `estimated` part and a list of reasons when "not available yet" (for example "2 SKUs have no cost").

### Daily snapshot (T-44)

Table `daily_metric` (tenant table with RLS):

| Column | Notes |
| --- | --- |
| `business_id`, `day`, `shop_id`, `sku_key`, `outcome` | key. `sku_key` is the linked inventory item, or the platform SKU when not linked. `outcome`: `valid`, `buyer_cancel`, `seller_cancel`, `failed_delivery`, `return_refund`, `unclassified` |
| `orders`, `units` | order count, quantity |
| `gross`, `discount`, `net` | bigint VND |
| `platform_fee`, `transaction_fee`, `shipping`, `packaging`, `affiliate`, `cogs`, `return_cost` | bigint VND |
| `estimated_amount` | the estimated part of the costs above |
| `missing` | `jsonb`: reasons for "not available yet" (for example missing cost) |
| `computed_at` | when it was computed |

Fixed expenses, other income and expenses and ad spend are not stored per SKU; they are read from their own tables when a daily total needs them. M7 reads this table together with the M5 breakeven ROAS.

## Edge cases

- An order settled in several transactions: all its settlement rows are summed (M2 keeps every row).
- A settlement adjustment not tied to an order: goes to "Other income and expenses from the platform" on its settlement day, not to a SKU.
- The average cost changes after an order left stock (a new receipt): the order's cost does not change.
- An unlinked platform SKU: revenue still counts; cost is "not available yet"; the SKU table shows the platform SKU with a "Link" button.
- A manually entered order has no actual fees: it always uses estimates.
- A month with no fixed expenses entered: fixed expenses are "not available yet", and so are operating profit and profit before tax (not treated as 0).

## Acceptance criteria

- [ ] Contribution profit per SKU matches the sample dataset written in the test (actual and estimated).
- [ ] Each cost is labelled actual or estimated; an estimate is replaced once the settlement arrives.
- [ ] Missing cost or missing rates give "not available yet" with a reason, never 0.
- [ ] Fees split over lines add up exactly to the order's fees.
- [ ] Totals from `daily_metric` equal the engine's direct result for the same period, platform and shop (test).
- [ ] Re-importing a file for past dates recomputes those days.
- [ ] Profit changes are shown as amounts of money.
- [ ] `daily_metric` and the thresholds table have RLS and go through the Business-scoped helper (Q-FND-2).
- [ ] The thresholds table holds the defaults listed in Q-THR-1, and every M4 rule reads from it.
- [ ] With no ads data for the period, ad spend is "not available yet", is not summed as 0, and every profit figure is marked "before ads"; with an ads file showing 0 spend, ad spend is 0 and the mark goes away.
