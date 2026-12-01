import 'server-only';

import { serverEnvSchema } from '@/schemas';
import type { ServerEnv } from '@/types';
import { normalizeSystemAdminEmail } from './system-admin';

// The app fails when a required variable is missing; nothing here reaches the browser.
export const parseServerEnv = (
  source: Record<string, string | undefined>,
): ServerEnv => {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const missing = result.error.issues
      .map(issue => issue.path.join('.'))
      .join(', ');
    throw new Error(`Invalid or missing environment variables: ${missing}`);
  }
  // Optional at startup (spec m1-system-admin, edge cases): the app starts
  // with no System Admin and logs the configuration error.
  const systemAdminEmail = normalizeSystemAdminEmail(source.SYSTEM_ADMIN_EMAIL);
  if (systemAdminEmail === null)
    console.error(
      'SYSTEM_ADMIN_EMAIL is missing or not a valid email: no System Admin exists.',
    );
  return { ...result.data, SYSTEM_ADMIN_EMAIL: systemAdminEmail };
};

let cached: ServerEnv | undefined;

export const getServerEnv = (): ServerEnv => {
  cached ??= parseServerEnv(process.env);
  return cached;
};
