# Milestone 4 Intent: Net Profit, Overview, Sales and Finance

**Milestone:** M4, "Net profit, Overview, Sales, Finance" (22 tickets from the Build Plan plus 13 new ones, T-139 to T-151: 35 tickets; one new M7 ticket, T-152; see "Changes from the Build Plan")
**Source:** Build Plan, section 5 (Milestones and tasks); Brief, Module 01 (Overview), 02 (Sales), 05 (Finance); Prototype `calc()`, `perOrder()`, `daily()`, `fixedBetween()`; the product owner's decisions of 2026-12-15 and 2026-12-16
**Status:** Approved by the product owner on 2026-12-16 (all proposals accepted). The order-outcome mapping (Q-OUT-3) was checked on 2026-12-16 on a real file with failed deliveries and a return.

## Goal

The shop owner knows how much they **really earn**: per SKU, per platform, per shop and for the whole Business, down to profit before tax. One metrics engine computes every number from the orders (M2), the platform fees and settlements (M2), the weighted average cost (M3) and the fixed expenses the Admin enters (M4). Overview, Sales and Finance only read from that engine, so their numbers always agree.

The owner also understands **why** the numbers move: whether a cancellation came from the buyer, the seller or a failed delivery; which provinces often fail delivery or return goods; whether revenue fell because of fewer orders, smaller orders, or more cancellations and returns; which products are group A and worth pushing, and which are group C and should be stopped.

**Principle:** code computes every number in the metrics engine. AI never calculates. The M4 shop health summary is rule-based, not AI. The AI Health Report in M7 only reads the numbers M4 has stored.

M4 keeps every rule from M1 to M3: only the Admin enters or changes data, Users are view-only; money is whole VND; missing data is shown as "not available yet" (saying what is missing) instead of 0, ad spend included (Q-OV-1, Q-PRF-11); every Admin change goes to the change log; each Business's data stays separate (RLS); the server never sends money figures to someone without the permission (Q-PERM-3).

## Definition of done

- Each SKU shows the correct net profit on the sample data: revenue minus platform fees, cost of goods, shipping and packaging, return costs, and ad spend when it can be attributed to the SKU.
- The profit-and-loss chain is correct from gross sales to profit before tax, and each line says whether it is actual (from the settlement file) or estimated (from the rates the Admin configured).
- Each cancelled or returned TikTok Shop order is tagged with one of four outcomes: buyer cancel, seller cancel, failed delivery, return/refund. The recipient province is stored.
- Overview, Sales and Finance show matching numbers for the same period, platform and shop.
- The Admin sees which orders need a claim and how long is left, which orders were charged unexpected fees, and which orders are unsettled or settled with a difference, using only the files already imported.
- Overview shows 3 to 5 rule-based key points on shop health.
- The daily snapshot table is running, stored per platform, per SKU and per order outcome, so M7 has 30 days of history.
- Repeat buyers are recognised per platform through a keyed hash of the buyer username, and the owner sees repeat rates, RFM segments and an estimated CLV.
- Users see only the modules and money figures they are granted.

## Changes from the Build Plan

| Change | Decision |
| --- | --- |
| New ticket **`orderoutcome`** (P0, before `salesov`): store substatus, cancel or return type, who cancelled, reason and recipient province; tag each cancelled or returned order with one of four outcomes. Needs a migration; already-imported TikTok Shop orders are filled from `raw`, not re-imported. | Q-OUT-1 to Q-OUT-5 |
| New ticket **`salesprovince`**: failed-delivery and return rate by province, using the 34 provinces in force since 2025-07-01. | Q-SAL-6 |
| New ticket **`salesabc`**: ABC product classification (A top 80% of revenue, B next 15%, C last 5%) with a suggested action. | Q-SAL-7 |
| New ticket **`salesmatrix`** (P2): growth and margin matrix, BCG style. | Q-SAL-8 |
| New ticket **`claimlist`**: returned and failed-delivery orders to claim, with a deadline countdown (the deadline is a per-platform setting) and a claimed flag. | Q-CLM-1 to Q-CLM-4 |
| New ticket **`feecheck`**: compare actual fees (from the settlement file) with expected fees from the configured rates. | Q-FEE-1, Q-FEE-2 |
| New ticket **`settlerecon`**: settlement reconciliation per order (expected versus settled, unsettled list). Overview with four cards (amount owed, unsettled, settled, discrepancy) and a table by shop; a detail view with platform fees, withheld VAT and withheld personal income tax per order. Uses the order file and the settlement file already imported; the unsettled file, when imported, gives the expected amount. Withdrawal-to-bank matching is T-153 in M6; no VAT invoice reconciliation, no accounting vouchers. | Q-REC-1 to Q-REC-17 |
| New tickets **`importutf8`**, **`importid`**, **`importperiod`**: refuse non-UTF-8 CSV files, refuse ids rounded by a spreadsheet, show each file's period in the import history. They fix M2 import and follow `m2-import-entry.md`. | Tickets `docs/tickets/T-146.md` to `T-148.md` |
| New tickets **`buyerkey`**, **`custcohort`**, **`custrfm`**: a keyed hash of the buyer username identifies repeat buyers (changes Q-IMP-10); repeat rate at 30/60/90 days, RFM segments and CLV estimate per platform. | Q-CUS-1 to Q-CUS-7 |
| New ticket **T-152 `aihealth`** in **M7** (not M4): Admin-only AI Health Report, generated once per Business and period, reading the M4 daily snapshot and the M5 breakeven ROAS, ending with an executive summary and 5 priority actions; AI writes, code computes. The Build Plan has no such ticket today (T-101 is `rephist`). No spec in M4. | Decided 2026-12-16 |
| Conversion rate (orders / visitors) is not built: the order file has no traffic data. | Decided 2026-12-16 |
| `salesdim`: net profit per SKU also subtracts return costs; adds a platform comparison table. | Q-SAL-4, Q-SAL-5 |
| `salestrend`: the month view covers up to 12 months. | Q-SAL-2 |
| `salestrend`: adds a revenue-change decomposition (orders × average order value, cancellations, returns) whose parts add up to the total change. | Q-SAL-3 |
| `ovtrend`: the daily snapshot table stores per platform, per SKU and per order outcome, so M7 can reuse it. | Q-PRF-8 |
| `ovhealth`: rule-based, not AI (already a Build Plan decision). | Q-OV-2 |
| `setthr` stays in M5, but M4 creates the thresholds table with defaults and reads from it. | Q-THR-1 |
| Shopee order outcomes wait for a real Shopee order file; M4 builds TikTok Shop first. | Q-OUT-5 |
| Platform-shipped TikTok Shop orders only: payment method (COD or Prepaid) is stored and filterable; failed COD deliveries and zero settlement rows of cancelled orders are handled in reconciliation; the settlement-waiting threshold is 21 days after delivery. Own-carrier COD statements are out of scope. | Q-OUT-6, Q-REC-13, Q-FEE-3, Q-CLM-5 |
| Settlement reconciliation names a reason for each discrepancy (affiliate commission, return or failed delivery, higher shipping fee, platform fees, withheld tax, other), groups the discrepancies by reason, tags orders that settle next period, and has quick actions (copy order ID, mark as checked, open in claim list) stored in one new `order_check` table. | Q-REC-14 to Q-REC-17, Q-CLM-6 |
| Cost of goods uses the weighted average cost decided in M3 (Q-ANL-1). M4 only reads it. | Q-ANL-1 |
| Missing ads data is "not available yet", never 0: profit is computed without it and labelled "before ads". Marketing (M5) computes each metric only when its own data exists (affiliate file or ads file). | Q-PRF-11 |
| `costs`: the Admin enters the platform fee rates per platform in Finance > Cost settings, either as one total rate (for example 21%) or split by fee type; nothing is pre-filled and every rate stays editable. | Q-PRF-3 |

## UI and UX principles

As in M3: a first-time reader understands each label; each computed figure has an "i" icon that explains it in plain words; estimated figures carry an "estimated" label and say which rate they use; when data is missing, say what is missing and give a button to fix it (for example "3 SKUs have no cost: enter cost").

## Out of scope

- Cash flow, runway and the real figure on the "Cash available" card (M6). The card shows "not available yet" in M4.
- Ad file import, campaign list, ROAS, POAS and breakeven ROAS (M5). Until ads data exists, ad spend shows "not available yet" and profit is labelled "before ads" (Q-PRF-11).
- The threshold settings screen (`setthr`, M5).
- The alert engine and notification delivery (M5).
- The AI Health Report (M7, T-152). M4 only provides the snapshot data.
- Shopee order file format (its own ticket, once a real file is available).
- Matching withdrawals with the money received in the bank: T-153 in M6 (the owner confirms each withdrawal, no bank statement import). VAT invoice reconciliation stays out (decided 2026-12-15: no accounting features).
- Tax: the app calculates no tax; platform-withheld tax is shown exactly as the platform reports it.

## Details

- `docs/spec/m4-profit-engine.md`: per-order fees, cost of goods, fixed-expense allocation, return costs, thresholds table, daily snapshot (T-26, T-27, T-28, T-44 storage part).
- `docs/spec/m4-finance.md`: fixed expenses, other income and expenses, profit and loss, Finance access, Finance CSV export, fee check, settlement reconciliation (T-84, T-85, T-86, T-89, T-41, T-144, T-145).
- `docs/spec/m4-overview.md`: six cards, shop health summary, cards by permission, charts, "Show details" fold (T-42, T-43, T-44, T-45, T-47, T-138).
- Import checks for encoding, rounded ids and file period (T-146 to T-148): ticket files in `docs/tickets/`, against `docs/spec/m2-import-entry.md`.
- `docs/spec/m4-customers.md`: repeat-buyer key, cohorts, RFM and CLV (T-149 to T-151).
- `docs/spec/m4-sales.md`: order outcomes, sales overview, trend and decomposition, dimensions, provinces, ABC, matrix, top, slow and problem products, order list and detail, claim list, Sales CSV export (T-48 to T-55, T-139 to T-143, T-41).

## Decisions of 2026-12-16

The product owner accepted every proposal of the review batch:

| # | Question | Decision |
| --- | --- | --- |
| Q1 | Do imported TikTok Shop orders need re-importing? | No. A migration fills the new columns from `raw`. Manually entered orders stay "Unclassified". |
| Q2 | Shopee has no order file format yet. | Later; M4 builds TikTok Shop first. |
| Q3 | The sample TikTok file has only buyer cancellations. | Resolved 2026-12-16: a second real order file has failed deliveries (all COD) and a return, and the rules classify them correctly. More samples are still welcome. |
| Q4 | What is a return cost? | Two-way shipping (actual from the settlement, otherwise estimated) plus the value of goods that come back damaged; applies to return/refund and failed delivery; a buyer cancel before shipping has none. |
| Q5 | Pre-fill the estimate rates? | No. The Admin enters them in Finance > Cost settings, as one total fee rate (for example the 21% a seller quoted) or split by fee type; until then, estimates are "not available yet". |
| Q6 | Thresholds live in `setthr` (M5). | M4 creates the thresholds table with defaults and uses it; the settings screen stays in M5. |
| Q7 | ABC actions and period. | A push, B discount or promote, C stop (C with stock left: clear out). Uses the selected period, at least 30 days. |
| Q8 | Province names after the 2025 reorganisation. | Map old and new names to the 34 provinces with a table in `src/constants`; unknown names are shown as written. |
| Q9 | How long to keep the daily snapshot? | Keep everything. |
| Q10 | "Cash available" and "Ad spend" cards in M4. | Ad spend shows "not available yet" when there is no ads data (changed later on 2026-12-16; it was 0 VND with a note), and profit is labelled "before ads"; Cash available shows "not available yet". |
| Q11 | Claim deadline. | A per-platform setting, prefilled with 24 hours (seller guides say 24 to 48 hours after the return arrives; not confirmed by the platforms), editable by the Admin. |
| Q12 | Where do actual fees come from? | The imported settlement (income) file; the order file has no fee columns. Unsettled orders are not checked. |
| Q13 | Settlement reconciliation in M4? | Yes, T-145, after `costs`. |
