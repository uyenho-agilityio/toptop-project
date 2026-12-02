// Sign-in limits and codes (spec Q-AUTH-1, Q-SEC-4).

// Sign-in attempts per client IP: 10 per 60 seconds (M1 default, Q-SEC-4).
export const SIGN_IN_RATE_LIMIT = { window: 60, max: 10 } as const;

// The page a signed-out visitor is sent to, without the locale prefix.
export const SIGN_IN_PATH = '/sign-in';

// The page an invited person opens from the invitation link (T-12), without the locale prefix.
export const INVITE_PATH = '/invite';

// Error code for a Google account with no invitation (Q-AUTH-1, Q-SYS-2).
export const NO_ACCESS_ERROR = 'no_access';

// Error code an API answers (401) to a request with no session (T-10).
export const UNAUTHORIZED_ERROR = 'unauthorized';

// Error code an API answers (403) when the signed-in person lacks the permission
// the route declares (T-14). The body carries no data and no hint of what exists.
export const FORBIDDEN_ERROR = 'forbidden';

// Better Auth endpoints the app uses (deny by default, Q-SEC-1). Any other
// path, such as the Organization plugin's, answers 404 until a ticket opens it.
export const AUTH_ALLOWED_PATHS = [
  '/sign-in/social',
  '/callback/:id',
  '/get-session',
  '/sign-out',
] as const;

// The page a signed-in person without access sees (T-10, Q-SYS-2), without
// the locale prefix.
export const NO_ACCESS_PATH = '/no-access';
