import 'server-only';

import { existsSync } from 'node:fs';
import { createDb } from '../database/client';
import { seedSampleData } from './seed';

// Run with `pnpm db:seed`. Loads the env files the way drizzle.config.ts does,
// then connects as the table owner (MIGRATION_DATABASE_URL), since the seed
// is not run by the app role.
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const connectionString =
  process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('MIGRATION_DATABASE_URL or DATABASE_URL must be set.');
  process.exit(1);
}

// Refuses unless NODE_ENV says this is a development or test run, e.g.
// `NODE_ENV=development pnpm db:seed`.
await seedSampleData(createDb(connectionString), process.env.NODE_ENV);
console.log('Sample data is in place.');
process.exit(0);
