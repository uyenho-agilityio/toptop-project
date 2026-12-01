import 'server-only';

import { z } from 'zod';

// The one System Admin is the account whose verified email is set in server
// configuration as SYSTEM_ADMIN_EMAIL (spec Q-SYS-1). The role is not stored:
// it is read from the configuration on every request, so changing the value
// removes the previous System Admin at once (Q-SYS-1b).

// Returns the configured email in lowercase, or null when it is missing or not
// an email. The caller logs the configuration error.
export const normalizeSystemAdminEmail = (
  raw: string | undefined,
): string | null => {
  const parsed = z.email().safeParse(raw?.trim().toLowerCase());
  return parsed.success ? parsed.data : null;
};

// Whether an account email is the configured System Admin. Google emails and
// the configured value are both compared in lowercase. With no System Admin
// configured, nobody matches.
export const isSystemAdmin = (
  email: string | null | undefined,
  systemAdminEmail: string | null,
): boolean =>
  systemAdminEmail !== null &&
  email !== null &&
  email !== undefined &&
  email.toLowerCase() === systemAdminEmail;
