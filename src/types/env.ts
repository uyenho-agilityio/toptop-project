import type { z } from 'zod';
import type { serverEnvSchema } from '@/schemas';

// `SYSTEM_ADMIN_EMAIL` is optional at startup: `null` when it is missing or
// invalid, so the app still starts with no System Admin (spec m1-system-admin).
export type ServerEnv = z.infer<typeof serverEnvSchema> & {
  SYSTEM_ADMIN_EMAIL: string | null;
};
