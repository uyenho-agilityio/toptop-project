# Spec: Customer Analysis (Repeat Buyers, Cohorts, RFM, CLV)

**Tickets:** T-149 `buyerkey` (new), T-150 `custcohort` (new), T-151 `custrfm` (new)
**Milestone:** M4
**Status:** Approved by the product owner on 2026-12-16. Changes Q-IMP-10 (M2), with the product owner's approval.

## Finding (sample checked 2026-12-16)

A real TikTok Shop order file (one month, 232 orders) was checked for buyer columns, counting values only; no buyer value was copied:

| Column | What it holds | Usable as a repeat-buyer key? |
| --- | --- | --- |
| `Buyer Username` | Filled on every order but one; 183 distinct values for 232 orders; 38 buyers ordered more than once in the month. | **Yes.** It is the same for every order of a buyer on that platform. |
| `Phone #` | Masked by the platform: only the country code, the first 3 digits and the last 2 digits are kept (shape `(+84)xxx****xx`). 9 masked values are shared by different usernames, and 2 buyers show 2 different masked values. | **No.** Different buyers collide, and one buyer can show several values. |
| `Recipient` | Recipient name, often different from the buyer. | No, and it is personal data. |
| `Province` | Recipient province (already kept, Q-IMP-10). | Context only. |

The settlement file has no buyer column. A buyer cannot be linked across platforms (TikTok Shop and Shopee usernames are unrelated), so customer figures are per platform.

## Decisions

| ID | Answer | Status |
| --- | --- | --- |
| Q-CUS-1 | **Repeat-buyer key = keyed hash of the platform's buyer username.** On import, the app computes HMAC-SHA256 with one server-side secret (`BUYER_KEY_SECRET`) over (business id, platform, buyer username), stores only the result as `buyer_key` on `sales_order`, and still drops the username itself. The secret is kept server-side (environment or key store, Q-SEC), never sent to the client. The key cannot be turned back into the username, and keys of two Businesses never match. | Decided 2026-12-16 |
| Q-CUS-2 | **Q-IMP-10 changes** from "buyer columns are dropped" to "buyer columns are dropped; the buyer username is replaced by its keyed hash". Phone, name, address, district and commune stay dropped. The hashed key is still pseudonymous personal data, so it is deleted with the Business and is never shown, exported or sent to AI; screens show "Customer #n" aliases. | Decided 2026-12-16 |
| Q-CUS-3 | **Already-imported orders have no key** (the username was dropped on import), so customer analysis starts from orders imported after `buyerkey` ships; re-importing older order files fills their keys. The screens say which period has keys. | Decided 2026-12-16 |
| Q-CUS-4 | **Cohort repeat rate (`custcohort`):** buyers grouped by the month of their first order; for each group, the % who order again within 30, 60 and 90 days; the same split by platform and by the first product bought. Only valid orders count (not cancelled, not returned). A group with fewer than 20 buyers is marked "little data". | Decided 2026-12-16 |
| Q-CUS-5 | **RFM segments (`custrfm`):** Recency (days since last order), Frequency (orders), Monetary (net revenue) per buyer, scored 1 to 5 by quintile within the platform. Segments: **Champions** (R ≥ 4, F ≥ 4), **Loyal** (F ≥ 4), **At risk** (R ≤ 2, F ≥ 3), **Lost** (R = 1, F ≤ 2), others **Regular**. Each segment shows buyers, revenue share and a rule-based suggestion (for example At risk: voucher to come back). Code computes every number; AI may only read them (M7). | Decided 2026-12-16 |
| Q-CUS-6 | **CLV estimate per platform** = average order value × average orders per buyer per year × average buyer lifetime in years (from first to last order, at least the observed span), shown with its inputs and labelled "estimate"; "not available yet" with less than 90 days of keyed orders. | Decided 2026-12-16 |
| Q-CUS-7 | **Permissions:** customer screens are part of the Sales module (view for Users with Sales permission, as today). No per-buyer money figure leaves the server for anyone without Sales permission. | Decided 2026-12-16 |

## Acceptance criteria

- [ ] Importing an order file stores `buyer_key` (keyed hash) and no username, phone or name; a test proves the raw username is not in any column or in `raw`.
- [ ] The same username in two Businesses gives two different keys.
- [ ] Repeat rates at 30/60/90 days match a sample dataset written in the test.
- [ ] RFM scores and segments match the sample dataset; segment rules read from the thresholds table.
- [ ] CLV shows its inputs and is "not available yet" with less than 90 days of keyed orders.
- [ ] No screen, export or AI tool shows a buyer key.
