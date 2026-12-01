# Spec: M1 Language, Theme and Sample Data

**Tickets:** T-129, T-130, T-134
**Milestone:** M1

## Decisions

| ID | Answer | Date |
| --- | --- | --- |
| Q-SEED-2 | **The M1 seed holds accounts, Businesses, shops and permissions only.** M1 has no orders or cost tables (decision of 2026-11-26: no cost or profit processing in M1, M4 adds the tables). Order fixtures for the engine tests are a test concern, see Q-ENG-3. | 2026-11-26, product owner |
| Q-SEED-3 | **Sample accounts sign in through a dev-only account picker**, like the account list in the Prototype (`loginView()`). It is off in production, where only Google sign-in exists. The seed also never runs in production. | 2026-11-26, product owner |
| Q-SEED-1 | **Keep the Prototype's sample roles as test data**: a System Admin, Admins and Users with different module grants. No new role is added. | 2026-11-26, product owner |
| Q-I18N-1 | **The default app language is English, unless the browser prefers Vietnamese.** A browser whose preferred language is Vietnamese opens in Vietnamese; any other opens in English. The language toggle switches at any time, as in the Prototype, and the choice it makes is remembered and wins over the browser language. Code, commits and docs are English only. | 2026-11-26, product owner; changed 2026-12-01, product owner (T-129 design: browser language first) |
| Q-I18N-2 | Language and theme are stored in the browser in M1. The theme uses `localStorage` (Prototype key `tt-theme`). The language uses the `NEXT_LOCALE` cookie for one year instead of `tt-lang`, because the server renders each page in the chosen language. | 2026-11-26, product owner accepted the proposed default; language storage changed 2026-12-01, product owner (T-129 design) |
| Q-I18N-3 | **Use `next-intl` (Next.js App Router) with exactly two languages: English (`en`) and Vietnamese (`vi`).** English is the default. No other language and no other i18n library. Messages live in one catalog per language. The product serves customers in Vietnam, so two languages are enough; code, commits and docs stay English only. | 2026-11-27, product owner |
| Q-I18N-4 | Language is a stored setting, not part of the URL. | 2026-11-26, product owner accepted the proposed default |
| Q-THEME-1 | The theme follows the system until the user toggles; after that the toggle keeps the choice (as in the Prototype). | 2026-11-26, product owner accepted the proposed default |

## Sources

- Brief 9 (UI/UX: English and Vietnamese, light and dark, responsive), 10 (MVP scope: realistic consistent mock data).
- Prototype: `ACT.lang`, `ACT.theme`, `L()`, `dec()`, `fmtDate()`, `money()`, the sample data block (`USERS`, `BIZ`, `SHOPS`, `TODAY`, `START`, `rng()`), chart color variables.
- Plan: tickets T-129, T-130, T-134; Language and accessibility section.

## Behavior

### Multi-language (T-129)

- Two languages: English (EN) and Vietnamese (VI). **English is the default, unless the browser prefers Vietnamese**; the language toggle switches at any time and its choice is remembered, as in the Prototype (Q-I18N-1). Code, commits and docs are English only.
- All visible text comes from message catalogs. There is no hard-coded text in code (Plan T-129).
- Dates, numbers and money follow the language (same helper as T-05):
  - Vietnamese: decimal comma, `d/m/yyyy`, amount suffixes "triệu" and "tỷ" for compact money.
  - English: decimal point, `Mon d, yyyy`, "M ₫" and "B ₫" for compact money.
  (Prototype `dec()`, `fmtDate()`, `money()`; the compact style is still open in Q-FND-4.)
- Switching language re-renders the page without a reload and updates the document `lang` attribute (Prototype `render()`).
- Names in data (shop names, product names, notes) are not translated; only app text is. Seed notes with both languages are catalog data.

### Light and dark themes (T-130)

- By default the theme follows the system setting. A manual toggle overrides it and is remembered (Prototype `ACT.theme`).
- Every color is a token with a light and a dark value, including the chart series colors `--chart-1` to `--chart-5` (the Prototype's `--c1` to `--c5`). Every chart must stay readable in both themes. No chart ships in M1, so M1 delivers the tokens and a readability check that later chart tickets reuse.
- The MVP has two themes only: light and dark. There is no color picker and no extra color theme. The theme choice stays in `localStorage` (Q-I18N-2, Q-THEME-1).
- The tokens are semantic (named by meaning, not by color) and are defined once, in the theme files in `src/themes` (see "Theme files"), by T-06. T-130 adds the toggle and the readability check on top of them. No file outside `src/themes` hard-codes a color, font, radius, shadow or size. Orange is only the value of `primary`, so a later color theme is one more theme file with token values, with no component change.
- The active theme is set by a `data-theme` attribute on `<html>` (`light` or `dark`). The toggle only changes this attribute; components never read which theme is active.
- The login screen and the blocked screen also follow the theme and language (Prototype `put()` shows the toggles there).

#### Color tokens

The light theme follows the approved reference screen: an orange primary color, a light peach page behind the app, white cards with large rounded corners and a soft shadow, and green, amber and red status labels. **All values are approximate**, estimated from the reference image; T-06 may adjust them to pass the readability check, but keeps the names and meanings.

| Token | Meaning | Light (approx.) | Dark (approx.) |
| --- | --- | --- | --- |
| `--primary` | Main action color: primary buttons, active menu item, selected state | `#FF5A1F` | `#FF7A45` |
| `--primary-foreground` | Text and icons on `primary` | `#FFFFFF` | `#1A120C` |
| `--ring` | Focus ring | `#FF5A1F` | `#FF7A45` |
| `--page` | Outer page background, behind the shell | `#FDEDE4` (light peach) | `#140E0A` |
| `--background` | App content background | `#FFF8F3` (light cream) | `#1A120C` |
| `--surface` | Cards, panels, popovers | `#FFFFFF` | `#241913` |
| `--border` | Card and input borders, dividers | `#F1E6DE` (very light) | `#3D2C1F` |
| `--foreground` | Main text | `#1F1A17` | `#F5EBE0` |
| `--muted-foreground` | Secondary text, labels, hints | `#756A63` | `#C2A58C` |
| `--success` | Positive status text and icons (In Stock, Active) | `#15803D` | `#56C98B` |
| `--success-soft` | Background of a success label | `#E7F7EE` | `#173826` |
| `--warning` | Warning status text and icons (Low Stock) | `#B45309` | `#F0A947` |
| `--warning-soft` | Background of a warning label | `#FEF3E2` | `#3A2C12` |
| `--danger` | Error status text and icons (Out of Stock) | `#B91C1C` | `#FF8A80` |
| `--danger-soft` | Background of a danger label | `#FDE8E8` | `#3A1A18` |
| `--chart-1` | Chart series 1 | `#FF5A1F` | `#FF7A45` |
| `--chart-2` | Chart series 2 | `#2F7F86` | `#5CC0C8` |
| `--chart-3` | Chart series 3 | `#8B4F8F` | `#D08AD4` |
| `--chart-4` | Chart series 4 | `#7A8A2E` | `#B5C65A` |
| `--chart-5` | Chart series 5 | `#4D607A` | `#8FA6C4` |

Shape tokens, the same in both themes:

| Token | Meaning | Value (approx.) |
| --- | --- | --- |
| `--radius-card` | Corner radius of cards and panels | `16px` |
| `--shadow-card` | Soft card shadow | `0 4px 16px rgb(0 0 0 / 0.06)` in light; near zero in dark, where the border carries the edge |

- A status label uses its color on its `-soft` background (for example `text-warning bg-warning-soft` for Low Stock). Text on `primary` is always `primary-foreground`.
- Readability: the text tokens above reach at least 4.5:1 on their background. White on the light `primary` is about 3.1:1, enough for button labels (bold or large text, 3:1) but not for small body text, so `primary` is not used as a small text color on light backgrounds. In dark, white on the lighter orange is too faint, so `primary-foreground` is dark ink there.
- Chart series 2 to 5 keep the Prototype's hues; series 1 uses the primary orange.

#### Theme files

Token values live in CSS, because Tailwind v4 builds its utility classes (`bg-primary`, `rounded-card`) from `@theme`, and switching CSS variables changes the theme without JavaScript or a flash on page load. Each value is written once, in one of these files in `src/themes`:

| File | Holds |
| --- | --- |
| `globals.css` | Only CSS that is global and set once: the Tailwind import, the imports of the files below, and base `body` styles. No token values. |
| `tokens.css` | Tokens that are the same in every theme (fonts, `--radius-card`, sizes), and the `@theme inline` block that maps each semantic variable to a Tailwind token (for example `--color-primary: var(--primary)`). |
| `light.css` | Light theme values of every color token and of `--shadow-card`, under `:root, [data-theme='light']`. |
| `dark.css` | Dark theme values of the same tokens, under `[data-theme='dark']`. |

- Every theme file sets the same list of tokens, so no theme falls back to another theme's value.
- A later color theme (for example blue and white) is one more file, such as `blue.css` under `[data-theme='blue']`, plus its import in `globals.css`. No component changes.
- TypeScript holds only what code needs to know, never token values: for example the list of theme names for the toggle in `src/constants`. Code that needs a color (a chart) uses the variable, such as `var(--chart-1)`.

### Sample data and test accounts (T-134)

- A sample dataset that matches the Prototype, for demos and tests (Brief 10: "realistic, consistent sample data").
- Prototype reference data:
  - "Today" is 2026-11-23, the data starts 2026-08-24 (about 90 days), generated by a seeded random generator so results repeat.
  - Business B1 "Mộc Mạc" (active, has data) with three shops: Mộc Mạc Official and Mộc Mạc Gốm on TikTok Shop, Mộc Mạc Shopee on Shopee.
  - Business B2 "Sắc Việt Decor" (active, no data), to test the empty workspace.
  - Accounts: System Admin; Admin Nguyễn Thu Lan (B1, all modules); Users Trần Minh (Overview, Sales, Inventory, Supplier), Lê Hà (Overview, Sales, Marketing, Finance), Đặng Sơn (Sales, Reports); Admin Võ Khang (B2). The Prototype's Pending registration (Phạm Quỳnh) has no equivalent now that sign-in is invite-only; use an uninvited Google account as the blocked-person test case.
- The seed must be repeatable (running it twice does not duplicate data) and must be able to grow when later milestones add tables.

## Edge cases

- A translation key is missing for the active language: show the English text, and report the missing key in development and in tests.
- Text length differs between languages: no clipped or overflowing labels in the shell.
- A browser blocks local storage or cookies: the app still works, with the system theme and the language from the browser (English unless the browser prefers Vietnamese). (The Prototype wraps storage access in try/catch.)
- A user changes language or theme on the login screen, then signs in: the choice is kept.
- Seed or account picker reached in production: both refuse to run. (Q-SEED-3)

## Acceptance criteria

- [ ] The app opens in English unless the browser prefers Vietnamese, and the whole app can be used in Vietnamese and in English, with no hard-coded text, and the language can be switched at any time.
- [ ] Dates, numbers and money follow the language.
- [ ] The theme follows the system by default, has a manual toggle, and the choice is remembered.
- [ ] Every color token in "Color tokens" has a light and a dark value, is defined only in the theme files in `src/themes` ("Theme files"), and passes a readability check in both themes; no file outside `src/themes` hard-codes a color.
- [ ] The seed creates the sample accounts, Businesses and shops listed above, with the module grants shown, and can be re-run safely.
- [ ] A dev-only account picker lets tests and demos sign in as each sample account, and it is disabled in production (Q-SEED-3).

## Out of scope for M1

- Responsive layout verification and accessibility audit (M8; build responsively from M1, per the Plan).
- Seeding the module data (orders, products, costs) before the tables exist (Q-SEED-2).
