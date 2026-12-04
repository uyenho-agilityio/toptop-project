# Project memory: rules for TopTop project

Rules that everyone who works on this repo, and every AI agent that edits it, must follow. `CLAUDE.md` holds the full project rules; this file lists the working rules that came up during development. When the two disagree, `CLAUDE.md` and the approved docs in `docs/` win.

## Before you push

- Run `pnpm format:check` before every push. CI runs it, and merges or scripted edits can leave files unformatted.
- Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before every push.
- Run the security checks before every push that touches data access, auth, server code, or the database:
  - the `rls-auditor` sub-agent, which checks Business (tenant) isolation, RLS on every tenant table, server-side permission checks, and that no secret reaches client code;
  - the `security-review` skill on the pending changes.
    Fix what they report, or say in the PR notes why a finding is accepted.
- Do not push a branch to `main`. Do not push or open a PR unless the owner of the change has said so.

## Git and pull requests

- One branch and one PR per ticket, started from `origin/main`.
- Branch name: `{type}/t-{ticket}-{slug}` when a ticket exists, for example `feat/t-03-record-source`. The `{ticket}` is the ticket file number in `docs/tickets`, never the GitHub issue number.
- Work with no ticket uses `{type}/{slug}`, for example `fix/dev-sign-in-security`. Never use a tool prefix such as `claude/`.
- Commit types come from `.claude/workflow.config.json`: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `style`, `perf`, `ci`, `build`.
- Commit messages are one line in Conventional Commits form (`feat: ...`, `docs: ...`). No body and no trailers such as `Co-Authored-By`.
- Split a change into logical commits, and make each commit pass lint, typecheck, test and format check on its own.
- The PR body has two sections, `## Summary` and `## Notes for review`. Use `Closes #n` in Notes when the PR closes an issue. Do not add generated-by footers or attribution lines.
- Extra work that a ticket does not cover is done in that ticket's branch and noted in its PR. Work that a ticket already covers goes to that ticket.

## Repository layout and files

- Use the standard folders in `src/`: `app`, `components`, `constants`, `hooks`, `i18n`, `schemas`, `server`, `services`, `stores`, `themes`, `types`, `utils`. Do not add a top-level `tests/` or `helpers/` folder.
- Tests sit next to the code, in a `__tests__/` folder. Shared test helpers live in the `__tests__/` folder of the code they serve.
- File names: one word when clear (`source.ts`), otherwise kebab-case (`record-source.ts`). Never camelCase. Component folders and component files use PascalCase (`SourceLabel/`, `NotFound/BackButton.tsx`).
- Each folder's `index.ts` only re-exports. Put constants and functions in their own file.
- In a feature component folder, `index.tsx` exports only the main component. Helper components go in their own file in the same folder.
- Only `components/commons` primitives are hook-free. Feature components may use hooks.
- Add `'use client'` only to the file a server component imports, and to interactive leaves.

## Naming

- Boolean props, variables and flags start with `is`: `isOpen`, `isWarning`.
- Unit test names start with `should` and a verb: `it('should ...')`.
- Event handlers start with a verb and are defined with `useCallback`. Do not use inline arrow functions in JSX event props.
- Constants use short UPPER_SNAKE names such as `TIME_DISMISS`. Do not repeat the file name in the constant name.

## Code style

- TypeScript only. Every function is an arrow function (ESLint `func-style`).
- Use `switch` instead of an `if` chain or nested ternaries when there are more than two branches.
- When a prop or element depends on a condition, spread it: `{...(isX && { slot: <A /> })}`.
- Import a folder through its alias, such as `@/utils`, not `@/utils/cn`.

## Styling

- Write styles inline as Tailwind classes. Do not add per-component CSS files, CSS modules or custom classes.
- Colors, fonts, radii, shadows and sizes are theme tokens, defined once in `src/themes`. Do not hard-code them. Read `docs/design/ui-ux.md` before you change the UI.
- Shared components take an optional `className`, merged with `cn`.
- `components/commons` holds generic primitives only; their look comes from props such as `variant`, `size` and `level`.

## Tests

- Tests come first for files in `src/schemas`, `src/stores`, `src/hooks`, `src/services`, `src/utils`, and `src/components/<Name>` (the `require-test-first` hook enforces this).
- Tenant data goes only through the shared Business-scoped helper.
