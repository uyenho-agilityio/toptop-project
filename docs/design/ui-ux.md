# UI and UX Rules

Rules for using TopTop's design system when building a screen. This file does not repeat values: token names, hex codes, the size scale and the breakpoints are in spec `m1-i18n-theme-seed.md` ("Color tokens", "Brand colors", "Theme files"), the class set of every variant and fill is in `src/utils/styles.ts`, and the shell and metric card are in spec `m1-foundation.md` (T-06, T-07). When this file and a spec disagree, the spec wins.

## Look

- A quiet, neutral page. Content sits on `surface` cards: `rounded-xl` with a thin border and a soft shadow in light, the border alone in dark.
- Controls and icon chips are `rounded-md`; pills, badges, swatches and segmented controls are `rounded-full`.
- One accent color: `primary`, chosen by the user. Use it for the main action, the selected state and the active menu item, never for decoration. `secondary` is for secondary actions and controls.
- Status colors only mean status: `success` good, `warning` needs attention, `error` bad or failed.
- Icon chips are `primary-soft` with `primary-text`.
- Titles are bold; supporting text is small and `muted-foreground`. Numbers use `tabular-nums`.
- The brand gradient is used on the sign-in page only.
- Never hard-code a color, size, radius, shadow or font, and never read the active theme in a component: semantic tokens make every theme and palette choice work.

## Layout

- The header has a fixed height (88px, the `header` token), so the title never moves between pages.
- Below the `md` breakpoint the sidebar becomes a drawer opened from the header's menu button.
- On phones the period filter and the compared period move from the header to the top of the page content, shown in full.
- Card grids go from one column on phones to more columns on wider screens. Nothing scrolls sideways.
- Spacing uses the named scale (`gap-sm`, `p-xl`), never raw numbers like `p-4`.

## Components

- Pick the look with `variant` and `fill` from `src/utils/styles.ts`:
  - `solid`: the one main action of an area, a selected segment, the ends of a picked date range. At most one solid primary button per area.
  - `soft`: badges, the active menu item, the days inside a picked range.
  - `outline`: a second action beside a solid one.
  - `ghost`: low-weight actions such as header icon buttons, menu items, "cancel".
- The change versus the previous period is a `Badge`: `success` when good, `error` when bad, `secondary` when flat or unknown. Good depends on the metric, not the arrow: costs going up is bad.
- A missing value is a note, not a number: smaller, muted, with its reason. A real 0 is a value.
- When the same class set or markup appears in a second place, make it a component instead of copying it: a generic look goes to `components/commons` (chosen with `variant`, `size` or `level`), anything tied to a feature goes to `components/<Name>`. A new color or look for one component is a new variant in `styles.ts`, not a `className` override.

## Vietnamese text

- Vietnamese has tall stacked marks (ấ, ệ, ỗ). Never use `leading-none` on text whose overflow is hidden: the marks get cut. Use `leading-tight` or the default line height.
- Vietnamese strings are often longer than English. Let lines wrap where they can; where they cannot, cut long text with an ellipsis and add a `title` with the full text.
- Check every screen in Vietnamese and English, on a phone and on a desktop width.

## Accessibility

- Text contrast is at least 4.5:1 in both themes and every palette choice; the readability test (`src/themes/__tests__/readability.test.ts`) checks it, and a new color is added to that test.
- Text on a solid fill is `solid-foreground`; text on a soft or plain background is the variant's `-text` shade.
- Hover only reacts on elements that can be clicked. A badge or an alert never changes on hover.
- Every action works by keyboard and shows the focus ring.
- An icon-only button has an `aria-label`; a decorative icon has `aria-hidden`; a toggle uses `aria-pressed`.
