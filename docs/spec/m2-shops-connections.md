# Spec: M2 Shops, Platform Connections and Filters

**Tickets:** T-30, T-31A, T-32A, T-36, T-23
**Milestone:** M2
**Status:** Approved by the product owner on 2026-12-03.

## Decisions

| ID | Answer | Date |
| --- | --- | --- |
| Q-SHOP-1 | A shop has a name and one platform. The platform is chosen when the shop is added and cannot change afterwards; selling on the other platform is another shop. | 2026-12-03, product owner accepted the proposed default |
| Q-SHOP-2 | Shops are never deleted. Deactivate and reactivate replace delete. An inactive shop keeps its records and its connection row, but it leaves the filters, the import shop list and every number, as in the Prototype (`okShop()` counts active shops only). | 2026-12-03, product owner accepted the proposed default |
| Q-SHOP-3 | Shop names are unique in a Business without regard to case or surrounding spaces, 1 to 80 characters. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-1 | One adapter shape per platform (`authorizeUrl`, `exchangeCode`, `refresh`, `revoke`), with three modes set per environment: `mock` (a fake authorization page inside the app, for development, tests and previews), `sandbox` (the platform's test environment) and `live`. Production stays `mock`-free: with no platform credentials configured, the Connect button is disabled with the note "not available yet". M2 is done when `mock` passes and, where the platform app is approved, `sandbox` works by hand. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-2 | Token lifetimes are read from each token response, never hard-coded (they differ by platform and change over time). A scheduled job (Cloudflare Cron Trigger, hourly) refreshes every access token that expires within the next 24 hours, and the server also refreshes before any platform call when the token has expired. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-3 | Tokens are encrypted with AES-GCM in the app, with a key from the `PLATFORM_TOKEN_KEY` secret (as in `m1-data-model.md`, assumption 5). Platform app ids and secrets come from environment secrets only. No token or secret reaches the browser, a log or the change log. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-4 | A platform shop can be connected to one TopTop shop in the whole app. Connecting a platform shop that is already connected elsewhere fails with a clear message and does not say which Business holds it. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-5 | When the authorization returns several platform shops (a Shopee main account, a TikTok seller with several shops): **Chosen: (a).** the Admin picks one in a short list after returning to the app; (b) take the first one; (c) refuse and ask the Admin to authorize a single shop. | 2026-12-03, product owner chose (a) |
| Q-CON-6 | In M2 "trigger a connection-error alert" means an in-app notice: while any active shop's connection is `expired` or `error`, an Admin sees a warning `Alert` at the top of every Business page, naming the shops and linking to Settings > Shops. Users do not see it. No email or Telegram; the M6 alert engine (`alertsys`) reuses the same condition. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-7 | Reconnecting must return the same platform shop as before. A different platform shop is refused with the message "this is a different shop: disconnect first, then connect". After a disconnect, any platform shop can be connected. | 2026-12-03, product owner accepted the proposed default |
| Q-CON-8 | Disconnect clears the tokens locally and asks the platform to revoke them (best effort: a failed revoke is logged, the local disconnect still succeeds). Imported and entered records of the shop stay. | 2026-12-03, product owner accepted the proposed default |
| Q-FLT-1 | As in the Prototype `filterBar()`: a platform select ("All platforms" and each platform that has an active shop) and a shop select ("All shops" and the active shops of the chosen platform). The platform select is hidden when every active shop is on one platform, and the shop select when there is one shop to choose. | 2026-12-03, product owner accepted the proposed default |
| Q-FLT-2 | The filters show on Overview, Sales, Marketing and Finance, next to the period filter (Q-PER-2). Supplier keeps the period only. They live in the URL as `platform` and `shop` next to the period parameters (Q-PER-4) and are kept across modules (T-24). | 2026-12-03, product owner accepted the proposed default |
| Q-FLT-3 | The Overview's Orders and Revenue cards read the imported orders through the engine in M2, replacing `SAMPLE_OVERVIEW_METRICS`, so the filters change real numbers. This moves the engine's database read (Q-ENG-2) from M4 to M2 and adds it to T-23, which grows from S to M. **Chosen: (a).** Yes, in T-23. (b) was to keep the demo numbers and only build the filter controls in M2. | 2026-12-03, product owner chose (a) |

## Sources

- Brief 6.2 (Shop management), 6.3 (Platform connections), 7 (Data sources: "A TikTok-only Business shows TikTok data", "combined and per-platform views"), 9 (Header: "Business and shop context ... relevant filters"), 8 (System monitoring: integration and sync failures, M7).
- Prototype: `PAGES.prefs` tab `shops`, `ACT['shop-add']`, `ACT['shop-add-go']`, `ACT['shop-st']`, `ACT['shop-conn']`, `ACT['shop-fix']`, `fixFilters()`, `okShop()`, `liveShop()`, `livePlats()`, `filterBar()`.
- Plan: Decisions (Organization), Architecture ("Platform connection": one adapter shape, authorization from M2 against mock data, webhooks only in M9), open decision "Real TikTok Shop and Shopee API access", milestone M2 and M9 done-when.
- Design: `docs/design/m1-data-model.md`, sections "Shops" and "Platform connections" (the `platform_connection` table, decision D-3).

## Behavior

### Manage shops (T-30)

- Settings gets its first real tab set for Admins (Settings stays hidden from Users, Q-AUTH-12): **Shops**, **Data import** and **Change log** (the last two in `m2-import-entry.md`). Members stays its own page.
- The Shops tab lists every shop of the Business: name, platform, shop status, connection status, last sync, and the actions. Inactive shops are listed after active ones, muted.
- **Add shop:** a dialog with name and platform (TikTok Shop or Shopee). The shop is created active with source `manual_entry`. The dialog has one solid primary button, "Add shop"; connecting is a separate action on the row (the Prototype's "Add and connect" is split, because a shop can live on imported data only).
- **Rename:** inline or in the same dialog; the same name rules (Q-SHOP-3).
- **Deactivate / reactivate:** a switch with a confirmation that says what changes: the shop leaves the filters, imports and every number, its data stays (Q-SHOP-2). Deactivating keeps the connection row and the scheduled refresh stops for it; reactivating resumes it.
- Every change writes a change-log entry (T-08) and applies on the next request.
- The connection record stays separate from the shop record (`platform_connection`, one row per shop at most).

### Connect TikTok Shop and Shopee (T-31A, T-32A)

- The M2 migration adds `platform_connection` exactly as designed in `m1-data-model.md` (decision D-3), with RLS and its composite foreign key to the shop.
- **Connect** on a shop row starts the platform's authorization for that shop's platform:
  1. The server creates a random, single-use `state` (at least 32 bytes, stored hashed, 10-minute expiry) tied to the Business, the shop and the Admin, and redirects to the adapter's authorization URL.
  2. The platform (or the mock page) sends the Admin back to the app's callback route with a code.
  3. The callback checks the signed-in Admin, the Business and the `state`, exchanges the code for tokens on the server, encrypts them (Q-CON-3), stores the platform shop id and name, and sets the status to `connected`.
  4. The Admin lands on Settings > Shops with a toast "Connected {shop}".
- TikTok Shop and Shopee differ in how a request is signed and how the shop id comes back. The adapter hides this; the rest of the app only sees the adapter shape (Q-CON-1). The adapter's exact endpoints and signatures are checked against the platform's current documentation when the ticket starts.
- **Refresh:** see Q-CON-2. A refresh that fails because the refresh token expired or was revoked sets the status to `expired`. Any other failure (network, platform error) sets `error` with a short cause and is retried on the next run.
- **Disconnect:** a confirmation, then Q-CON-8. Status `disconnected`; the row and the platform shop id stay for the history.
- **Reconnect:** the same flow as Connect, offered when the status is `expired`, `error` or `disconnected` (Q-CON-7).
- **Mock mode:** the fake authorization page offers "Approve" and "Deny" and can return a token that expires in one minute, so refresh and expiry can be tested without a platform.
- Only the Admin can connect, refresh, disconnect or reconnect. Each action writes a change-log entry with no token in it.

### Connection status per shop (T-36)

- Each shop row shows a status `Badge`:

| Status | Badge | Meaning | Action on the row |
| --- | --- | --- | --- |
| Not connected (no row) | `secondary` | Uses imported and entered data only | Connect |
| `connected` | `success` | Tokens valid | Disconnect |
| `expired` | `warning` | The authorization ended; data from the platform stops in M9 | Reconnect (solid primary) |
| `error` | `error` | The last refresh or call failed, with its cause | Reconnect |
| `disconnected` | `secondary` | The Admin disconnected it | Connect |

- **Last sync** shows the "not available yet" note in M2 (T-04), because sync is M9. **Connected since** shows `connected_at`.
- **Error cause** is a short plain-language sentence from the i18n catalog, chosen by an error code (for example "The platform refused the renewal; reconnect the shop"), with the time it happened. The raw platform message is logged on the server and never shown.
- **Alert:** Q-CON-6.

### Platform and shop filters (T-23)

- Q-FLT-1 and Q-FLT-2. Choosing a platform resets the shop to "All shops" when the chosen shop is not on that platform (Prototype `fixFilters()`).
- Invalid, inactive or foreign shop ids and unknown platform values in the URL fall back to "All", with no error page (same rule as the period, `m1-period-filter.md`).
- The server applies the filter: the shop ids are checked against the Business before any query, so a tampered `shop` value never reads another Business's rows (RLS also prevents it).
- The Overview's Orders and Revenue cards call the engine with the period, platform and shop, from the `sales_order` table (`m2-import-entry.md`). With no orders in the range the cards show 0, and with no shop at all they show the "not entered yet" note. Cost and Profit stay "not entered" (Q-ENG-1).

## UI

Follows `docs/design/ui-ux.md` and the shell in `m1-foundation.md`.

- **Settings tabs:** a pill segmented control (`rounded-full`), the selected tab solid primary, at the top of the page content; on phones it scrolls inside its own row only, never the page.
- **Shops list:** a `surface` card with a table on desktop. Below `md` each shop becomes a stacked card (name and platform, then the status badge, then the actions), so nothing scrolls sideways.
- **Buttons:** "Add shop" is the one solid primary button of the card header. Row actions are `outline` (Connect, Disconnect), except Reconnect on an `expired` or `error` row, which is solid primary. Disconnect and Deactivate open a confirmation dialog whose confirm button is `error` solid.
- **Shop status** is a switch with a visible label ("Active" / "Inactive") and `aria-pressed` or a native checkbox role.
- **Connection notice:** a warning `Alert` (Q-CON-6), never dismissable while the condition lasts, below the header.
- **Filters:** two compact selects after the period pills, same height as the pills. A new generic `Select` primitive goes in `components/commons` (none exists yet), styled with the theme tokens. On phones they move with the period filter to the top of the page content.
- **Text:** long shop names are cut with an ellipsis and a `title`; platform names are not translated; every other string comes from the catalogs in both languages. Check every screen in Vietnamese and English, on a phone and a desktop width.
- **Accessibility:** every action works by keyboard; icon-only buttons have an `aria-label`; badges and alerts never change on hover.

## Security baseline

M1's measures apply unchanged (Q-FND-2, Q-SEC-1 to Q-SEC-7). M2 adds:

- **Authorization:** every shop and connection route and server action requires the Admin role of the request's Business, deny by default; Users get HTTP 403 and the System Admin has no Business context (T-17).
- **Tenant isolation:** `platform_connection` has RLS by Business and the composite foreign key to `shop`; the token refresh job opens the shared helper once per Business, so it also runs under RLS.
- **OAuth:** `state` is random, hashed at rest, single-use, bound to the Admin's session, Business and shop, and expires in 10 minutes. The callback rejects a missing, reused, expired or foreign `state` and never trusts a shop id from the query string. Redirect URLs are fixed per environment; no open redirect.
- **Secrets and tokens:** Q-CON-3. The app fails at startup when a mode other than `mock` lacks its platform secrets or `PLATFORM_TOKEN_KEY`.
- **Validation:** shop name, platform code, shop id and every callback parameter are checked with Zod on the server.
- **Rate limits:** starting a connection is limited to 10 per hour per Admin; the callback to 20 per minute per IP. Over the limit: HTTP 429.
- **Logging:** platform errors are logged without tokens, codes or secrets.

## Edge cases

- The Admin denies the authorization on the platform page: back on Settings > Shops with "Connection cancelled"; nothing changes.
- The callback arrives after 10 minutes, twice, or in another browser: rejected, "The connection link expired; try again".
- The platform shop is already connected to another TopTop shop or Business: refused (Q-CON-4).
- The authorization returns several platform shops: Q-CON-5.
- Reconnect returns a different platform shop: refused (Q-CON-7).
- The platform authorizes a shop on the other platform (a Shopee code for a TikTok shop): impossible by design, the adapter is chosen from the shop's platform; a mismatch in the response is an error.
- The refresh token expires while nobody is signed in: the job sets `expired`, and the Admin sees the notice at the next visit.
- The token key is rotated: tokens that cannot be decrypted are treated as `expired` and need a reconnect (key rotation itself is M8 hardening).
- A shop is deactivated while it is the selected shop in someone's URL: their next page falls back to "All shops".
- The last active shop of a platform is deactivated: that platform leaves the platform select; if one platform remains, the select hides.
- A Business with no shops: the filters hide, the Overview cards show the "not entered yet" note, and the Shops tab shows an empty state with "Add shop".
- Two shops with names that differ only by case or spaces: refused (Q-SHOP-3).
- A User or the System Admin calls a shop or connection API: HTTP 403 (User) or no Business context (System Admin), with no data in the response.
- The platform credentials are not configured in an environment: the Connect button is disabled with "not available yet" (Q-CON-1).

## Acceptance criteria

- [ ] An Admin can add, rename, deactivate and reactivate a shop; each shop has one platform that cannot change; names are unique per Business; shops are never deleted.
- [ ] An inactive shop leaves the filters, the import shop list and every number, and keeps its data.
- [ ] `platform_connection` is added by a new migration as designed in `m1-data-model.md`, with RLS and the composite foreign key, and is separate from `shop`.
- [ ] Connect, disconnect and reconnect work for TikTok Shop and Shopee in `mock` mode in automated tests, with no real user; the `state` check rejects missing, reused, expired and foreign values.
- [ ] Tokens are encrypted at rest, never sent to the browser or written to a log or the change log; a test checks the stored value is not the plain token.
- [ ] The refresh job renews tokens that expire within 24 hours and sets `expired` or `error` on failure, with a cause.
- [ ] Each shop row shows its connection status, connected since, last sync as "not available yet", and the error cause; Reconnect is offered on `expired` and `error`.
- [ ] An Admin sees the connection notice while any active shop is `expired` or `error`; a User never sees it.
- [ ] Platform and shop filters show and hide as in Q-FLT-1, live in the URL, survive module changes, and fall back to "All" on bad values.
- [ ] The Overview's Orders and Revenue cards come from imported orders through the engine and change with the period, platform and shop filters.
- [ ] Every shop and connection route has a permission check and a validation schema; the permission-matrix test covers them for Admin, User and System Admin.
- [ ] Every screen works in Vietnamese and English, light and dark, on a phone and a desktop width, with no sideways scroll.

## Out of scope for M2

- Calling platform data APIs, scheduled sync, webhooks and real sync times (M9).
- Testing with a real shop (M9).
- Alert rules, thresholds and delivery (M6); integration failures in the System Console (M7).
- Business settings (name, currency, time zone) (M6).
- Rotating the token key (M8).
