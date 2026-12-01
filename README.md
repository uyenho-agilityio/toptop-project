# TopTop Project

An online shop management platform for TikTok Shop and Shopee sellers in Vietnam: sales, marketing, inventory, suppliers, finance, tax, reports and an AI assistant in one app.

## Fixed rules

- Only the Admin can edit or enter data; Users are view-only.
- The Tax tab is always hidden from Users.
- The System Admin does not automatically get access to finance or tax data.
- The app does not calculate tax; it only manages tax information.

## Build Plan

135 tickets across 9 milestones (M1–M9), with a Vietnamese/English toggle (English by default), light and dark themes, and an architecture and tech stack section.

- In this repo: [`.artifacts/toptop-build-plan.html`](.artifacts/toptop-build-plan.html) (open it in a browser)

## Tech stack

- Next.js on Cloudflare Workers through OpenNext (`@opennextjs/cloudflare`)
- Tailwind CSS and shadcn/ui
- Neon PostgreSQL (Singapore) with Drizzle ORM, connected through Hyperdrive
- Better Auth (Google sign-in, Organization plugin: each Business is an organization that holds many shops)
- One adapter shape for TikTok Shop, Shopee and CSV; webhooks through Cloudflare Queues
- Ask AI uses the Claude API (Admin only, read-only tools, cannot read Tax data)
- Tests: Vitest and Testing Library (tests first), Playwright for 4 flows, and API-level permission-matrix tests for role scenarios

## Getting started

Requires Node 22 and pnpm 10.

```bash
pnpm install
cp .env.example .env.local   # fill in real values; never commit this file
pnpm dev
```

| Command                                    | What it does                                             |
| ------------------------------------------ | -------------------------------------------------------- |
| `pnpm dev`, `pnpm build`                   | Next.js dev server and production build                  |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | ESLint, TypeScript (strict), Vitest                      |
| `pnpm format`, `pnpm format:check`         | Prettier                                                 |
| `pnpm db:generate`, `pnpm db:migrate`      | Generate and apply database migrations (`migrations/`)   |
| `pnpm cf:build`, `pnpm cf:preview`         | OpenNext build for Cloudflare Workers, local Workers run |
| `pnpm cf:deploy`                           | Build and deploy to Cloudflare Workers                   |

## Folder structure

```text
migrations/              Database migrations (SQL), one new file per change
src/
├── app/                 Routes: pages per language in [locale], API in api
├── components/          Feature components, one folder per component
│   ├── commons/         Generic primitives (Button, Card, Heading, Text...)
│   └── ui/              Generated UI primitives (shadcn/ui)
├── constants/           Fixed values shared by the app
├── hooks/               Reusable React hooks used by components
├── i18n/                Language routing and translated messages
├── schemas/             Validation schemas for input and environment (Zod)
├── server/              Code that runs only on the server
│   ├── database/        Database connection, tables and Business-scoped queries
│   ├── auth.ts          Sign-in and Business membership (Better Auth)
│   └── env.ts           Server environment variables
├── services/            Browser-side calls to the app's API
├── stores/              Client-side state shared between components
├── themes/              Tailwind setup and global CSS
├── types/               Shared TypeScript types and database models (Business, User, Shop)
└── utils/               Small shared functions
```

## Working with Claude Code

`.claude/` holds the project hooks, sub-agents and skills. See `CLAUDE.md` for the rules. Run `.claude/hooks/test-hooks.sh` to check the hooks.
