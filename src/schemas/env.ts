import { z } from 'zod';
import { CONNECTION_MODES } from '@/constants';

// A 32-byte key in base64, for AES-256-GCM (spec Q-CON-3).
const isTokenKey = (value: string): boolean => {
  try {
    return Buffer.from(value, 'base64').length === 32;
  } catch {
    return false;
  }
};

// Secrets are read only from environment variables (spec Q-SEC-3).
export const serverEnvSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    // Keys the repeat-buyer key of each imported order (T-149, spec m4-customers Q-CUS-1).
    BUYER_KEY_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    // Platform connections (T-31A, Q-CON-1). `off` unless set; the app starts
    // without a platform key in that mode.
    PLATFORM_CONNECTION_MODE: z.enum(CONNECTION_MODES).default('off'),
    // Encrypts platform tokens at rest (Q-CON-3).
    PLATFORM_TOKEN_KEY: z.string().refine(isTokenKey).optional(),
    // Bearer secret of the token refresh job's route. Unset: the route does not exist.
    PLATFORM_JOB_SECRET: z.string().min(32).optional(),
  })
  .refine(
    input =>
      input.PLATFORM_CONNECTION_MODE === 'off' || input.PLATFORM_TOKEN_KEY,
    {
      message: 'PLATFORM_TOKEN_KEY is required when a connection mode is on',
      path: ['PLATFORM_TOKEN_KEY'],
    },
  );
