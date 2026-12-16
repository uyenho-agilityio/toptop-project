# Spec: M4 Overview (Six Cards, Shop Health, Cards by Permission, Charts, "Show details")

**Tickets:** T-42 `ovcards`, T-138 `ovhealth`, T-43 `ovperm`, T-44 `ovtrend`, T-45 `ovsplit`, T-47 `ovfold`
**Milestone:** M4
**Status:** Approved by the product owner on 2026-12-16.

## Decisions

| ID | Answer | Status |
| --- | --- | --- |
| Q-OV-1 | **Six cards:** Net revenue; Orders (with cancel and return rate); Profit before tax (with margin); Cash available; Ad spend (with ROAS); Products to reorder. Each card has an "i" and compares with the previous period. In M4, "Cash available" shows "not available yet" (cash flow is M6). **"Ad spend" shows "not available yet"** when there is no ads data, with the reason "no ads data imported yet", and so does ROAS; no exception to the "not available yet instead of 0" rule. The Profit before tax card is still computed and is labelled **"before ads"** with a visible note while ad spend is not available. | Decided 2026-12-16, product owner; replaces the earlier 0 VND rule |
| Q-OV-2 | **The shop health summary is rule-based, not AI.** 3 to 5 points, each with one sentence, a metric, a level (good, needs attention, critical) and a link to its module. Only points from modules the viewer is granted. Missing data says "not available yet" instead of guessing. | Decided (Build Plan) |
| Q-OV-3 | **Health rules** (first set; thresholds from the thresholds table, Q-THR-1): (1) profit before tax and its change in money; (2) margin against the target (default 10%); (3) sharp revenue drop (30% or more against the previous period) with the largest part of the decomposition (m4-sales, Q-SAL-3); (4) high cancel or return rate (10% or more) with the outcome group that weighs most (seller cancel, failed delivery, ...); (5) products to reorder; (6) SKUs without cost that make profit "not available yet". Sorted by level (critical first), at most 5; when fewer than 3 points have a problem, "good" points fill up to 3. | Decided 2026-12-16 |
| Q-OV-4 | **Trend charts** for revenue, profit and orders: current versus previous period, read from `daily_metric` (m4-profit-engine, Q-PRF-8). | Decided 2026-12-16 |
| Q-OV-5 | **Split charts:** revenue by platform and by shop only when there is more than one; top-selling products; expense breakdown. | Decided (Build Plan) |
| Q-OV-6 | **"Show details"** is closed by default and holds the products table, quick checks and the latest report (reports come in M7; that part stays hidden until then). | Decided 2026-12-16 |

## Behaviour

- A card is hidden when the User cannot open its module (T-43); clicking a card opens the module with the same filters.
- The health summary sits at the top of the page, above the six cards. Each point comes from a pure rule function that reads the engine's result; no AI-generated text.
- Every number on Overview equals the same number in Sales and Finance for the same filters (comparison test).

## Acceptance criteria

- [ ] The six cards match the sample dataset; a card without data shows "not available yet" with a reason, Ad spend and ROAS included; with no ads data, Profit before tax carries the "before ads" label and note.
- [ ] The health summary shows 3 to 5 rule-based points; each rule has a test of its input and output sentence.
- [ ] A User sees only cards and points of granted modules; the API returns no numbers of other modules.
- [ ] Trend charts read the snapshot and match the engine.
- [ ] Platform and shop charts are hidden when there is only one.
