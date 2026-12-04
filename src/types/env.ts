import type { z } from 'zod';
import type { serverEnvSchema } from '@/schemas';

// `SYSTEM_ADMIN_EMAIL` is optional at startup: `null` when it is missing or
// invalid, so the app still starts with no System Admin (spec m1-system-admin).
// The input type: a defaulted variable (PLATFORM_CONNECTION_MODE) may be absent in
// a test or a literal and is read with its default by the code that uses it.
export type ServerEnv = z.input<typeof serverEnvSchema> & {
  SYSTEM_ADMIN_EMAIL: string | null;
};
