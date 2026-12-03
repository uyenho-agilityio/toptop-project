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
| Q-I18N-2 | Language and theme are stored in the browser in M1. The theme uses `localStorage` (Prototype key `tt-theme`); the brand colors picked on the Profile page use `tt-primary` and `tt-secondary`. The language uses the `NEXT_LOCALE` cookie for one year instead of `tt-lang`, because the server renders each page in the chosen language. | 2026-11-26, product owner accepted the proposed default; language storage changed 2026-12-01, product owner (T-129 design) |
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
- Switching language loads the same page again (same path, query and hash) in the other language and updates the document `lang` attribute. A full load, not a client-side one, because the language is the root layout's segment: a client-side switch rebuilt `<html>` without the theme script and left pages in the old language in the router cache.
- Names in data (shop names, product names, notes) are not translated; only app text is. Seed notes with both languages are catalog data.

### Light and dark themes (T-130)

- By default the theme follows the system setting. A manual toggle overrides it and is remembered (Prototype `ACT.theme`).
- Every color is a token with a light and a dark value, including the chart series colors `--chart-1` to `--chart-5` (the Prototype's `--c1` to `--c5`). Every chart must stay readable in both themes. No chart ships in M1, so M1 delivers the tokens and a readability check that later chart tickets reuse.
- The MVP has two themes only: light and dark. On top of them, the brand colors are chosen from a fixed palette: a main color (`primary`: orange, yellow or blue) and an accent color (`secondary`: neutral, yellow or blue), picked with the color switch on the Profile page ("Brand colors" below). There is no free color picker. The theme and color choices stay in `localStorage` (Q-I18N-2, Q-THEME-1).
- The tokens are semantic (named by meaning, not by color) and are defined once, in the theme files in `src/themes` (see "Theme files"), by T-06. T-130 adds the toggle and the readability check on top of them. No file outside `src/themes` hard-codes a color, font, radius, shadow or size. Orange is only the default value of `primary`, so a new brand color is one more line in `palette.css`, with no component change.
- The active theme is set by a `data-theme` attribute on `<html>` (`light` or `dark`). The toggle only changes this attribute; components never read which theme is active.
- The brand colors are set by `data-primary` and `data-secondary` on `<html>`. An inline script in `<head>` sets all three attributes from `localStorage` before the first paint, so the page never flashes the wrong theme or color.
- The login screen and the blocked screen also follow the theme and language (Prototype `put()` shows the toggles there).

#### Color tokens

The look follows a neutral reference: a near-white page (near-black in dark), white cards with a thin border and a soft shadow (the border alone in dark), generous radius, one accent color from the palette, bold titles and muted small text. Values are in the theme files; this section gives names and meanings.

Palette and status colors, the same in both themes (`palette.css`):

| Token | Meaning | Value |
| --- | --- | --- |
| `--palette-orange`, `--palette-yellow`, `--palette-blue`, `--palette-neutral` | The brand palette: one hex per color | `#ff8c00`, `#fbbf24`, `#3b9cf0`, `#a1a1aa` |
| `--primary` | Main color: primary buttons, selected state, active menu item | orange (default), yellow or blue, chosen by `data-primary` |
| `--secondary` | Accent color: secondary buttons and controls | neutral (default), yellow or blue, chosen by `data-secondary` |
| `--success` | Positive status | `#22c55e` |
| `--warning` | Warning status | `#f59e0b` |
| `--error` | Error status (formerly `danger`) | `#ff3b30` |
| `--info` | Information status, such as a toast notice | `#0077be` (ocean blue) |

Tokens shared by every theme (`tokens.css`):

| Token | Meaning |
| --- | --- |
| `--solid-foreground` | The one text color on every solid fill (`#111113`), for every palette and status color in both themes. Tailwind maps `primary-foreground`, `secondary-foreground` and the status foregrounds to it. |
| `--ring` | Focus ring, the primary color |
| `--gradient-brand` | The primary color fading into the surface; used only on the sign-in page |

Theme tokens, with a light and a dark value (`light.css`, `dark.css`):

| Token | Meaning |
| --- | --- |
| `--page` | Outer page background, behind the shell |
| `--background` | Quiet fills: hover on menu items and rows |
| `--surface` | Cards, panels, popovers, header and sidebar |
| `--border` | Card and input borders, dividers |
| `--foreground` | Main text |
| `--muted-foreground` | Secondary text, labels, hints |
| `--{variant}-soft` | Tinted background of each variant (`primary`, `secondary`, `success`, `warning`, `error`, `info`), derived with `color-mix` from the variant and the surface |
| `--{variant}-text` | Text of each variant on a soft or plain background, derived with `color-mix` (darkened in light, lightened in dark) |
| `--chart-1` to `--chart-5` | Chart series; series 1 follows the primary color, 2 to 5 keep the Prototype's hues |
| `--shadow-xs` to `--shadow-lg` | Soft shadows in light; none in dark, where the border carries the edge |

Shape and size tokens, the same in both themes (`tokens.css`): one size scale, `2xs`, `xs`, `sm`, `md`, `lg`, `xl`, `2xl`, used for spacing, radius and text; control heights `control-xs` to `control-xl`; icon sizes `icon-2xs` to `icon-2xl`; breakpoints `sm` 560px, `md` 900px, `lg` 1100px; the sidebar width and the header height (88px). Cards use `rounded-xl`, controls `rounded-md`, pills `rounded-full`. The font is Inter with the Vietnamese subset, loaded with `next/font`.

- Components take their look from a variant (`primary`, `secondary`, `success`, `warning`, `error`, `info`) and a fill (`solid`, `soft`, `outline`, `ghost`). Every variant x fill class set is written out once, in `src/utils/styles.ts`. A solid fill uses `solid-foreground` text; soft, outline and ghost fills use the variant's `-text` color.
- Readability: a test (`src/themes/__tests__/readability.test.ts`) checks every palette and status color in both themes: `solid-foreground` on each solid fill, each `-text` color on its soft fill and on the surfaces, and the text tokens on the backgrounds.

#### Brand colors

- The Profile page has a color switch (`ColorSwitch`, built on the `usePalette` hook) with two rows of round swatches: the main color (`primary`) and the accent color (`secondary`). The selected swatch has a ring and `aria-pressed`.
- A choice sets `data-primary` or `data-secondary` on `<html>` and is stored in `localStorage` (`tt-primary`, `tt-secondary`). A missing or unknown stored value falls back to orange and neutral.

#### Theme files

Token values live in CSS, because Tailwind v4 builds its utility classes (`bg-primary`, `rounded-xl`) from `@theme`, and switching CSS variables changes the theme without JavaScript or a flash on page load. Each value is written once, in one of these files in `src/themes`:

| File | Holds |
| --- | --- |
| `globals.css` | Only CSS that is global and set once: the Tailwind import, the imports of the files below, and base `body` styles. No token values. |
| `tokens.css` | Tokens that are the same in every theme (font, size scale, radius, `--solid-foreground`, `--ring`, `--gradient-brand`), the `dark` variant, and the `@theme inline` block that maps each semantic variable to a Tailwind token (for example `--color-primary: var(--primary)`). The default Tailwind palette is reset, so only the semantic colors produce utilities. |
| `palette.css` | One hex per brand and status color, and the `[data-primary]` and `[data-secondary]` selectors that pick `--primary` and `--secondary`. |
| `light.css` | Light values of the neutrals, the derived soft and text shades, the chart colors and the shadows, under `:root, [data-theme='light']`. |
| `dark.css` | Dark values of the same tokens, under `[data-theme='dark']`. |

- Every theme file sets the same list of tokens, so no theme falls back to another theme's value.
- A new brand color is one more `--palette-*` line and its selectors in `palette.css`, plus its name in `src/constants/theme.ts`. No component changes.
- TypeScript holds only what code needs to know, never token values: for example the theme names, the selectable colors and the storage keys in `src/constants/theme.ts`. Code that needs a color uses the variable, such as `var(--chart-1)` or `bg-(--palette-blue)`.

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
- [ ] Every color token in "Color tokens" is defined only in the theme files in `src/themes` ("Theme files"), the theme tokens have a light and a dark value, and every palette and status color passes the readability check in both themes; no file outside `src/themes` hard-codes a color.
- [ ] The Profile page lets the person pick the main and accent colors from the palette; the choice is remembered and applied before the first paint.
- [ ] The seed creates the sample accounts, Businesses and shops listed above, with the module grants shown, and can be re-run safely.
- [ ] A dev-only account picker lets tests and demos sign in as each sample account, and it is disabled in production (Q-SEED-3).

## Out of scope for M1

- Responsive layout verification and accessibility audit (M8; build responsively from M1, per the Plan).
- Seeding the module data (orders, products, costs) before the tables exist (Q-SEED-2).
