import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';

// Runs the sample data seed (T-134) outside Next.js. `server-only` throws
// outside a React Server build, so it is aliased to its empty entry here, as
// vitest does, and `@/` points at src.
const root = fileURLToPath(new URL('..', import.meta.url));
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': `${root}src`,
    'server-only': `${root}node_modules/server-only/empty.js`,
  },
});

await jiti.import(`${root}src/server/seed/run.ts`);
