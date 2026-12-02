// Where a request stands against invite-only access (spec Q-AUTH-1, T-10).
// `blocked`: signed in, but the account or its Business is not active, or the
// person is not a member of any Business.
import type { ModuleCode } from './shell';

export type AccessStatus = 'signed_out' | 'blocked' | 'allowed';

// What a route or page needs before it runs (T-14, deny by default). Every API
// route declares one. `system-admin` is the configured System Admin; `admin`
// and `ask-ai` are the Admin role of the caller's Business (Q-AUTH-8: Ask AI is
// Admin only); `{ module }` is a module the caller may open (Q-AUTH-2).
export type Permission =
  'system-admin' | 'admin' | 'ask-ai' | { module: ModuleCode };
