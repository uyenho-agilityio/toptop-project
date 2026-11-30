import { defineConfig } from 'drizzle-kit';
import { existsSync } from 'node:fs';

// `server-only` in the tables file needs the react-server condition: run through `pnpm db:generate`.

// Drizzle Kit does not read Next.js env files, so load them here with Node's
// parser (no shell `source`, which breaks on the `&` in Neon URLs). Variables
// already set in the shell win, and `.env.local` wins over `.env`, as in Next.js.
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/database/tables.ts',
  casing: 'snake_case',
  out: './migrations',
  // Migrations run as the table owner; the app's DATABASE_URL is the app role.
  dbCredentials: {
    url: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? '',
  },
});
