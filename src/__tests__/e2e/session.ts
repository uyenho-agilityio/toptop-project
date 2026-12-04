import { createHmac, randomBytes } from 'node:crypto';
import { Pool } from '@neondatabase/serverless';
import type { BrowserContext } from '@playwright/test';

// Test data and sign-in for the end-to-end tests (T-31A and the flows after it).
//
// The app signs in only with Google, so a test signs in by writing a session row
// and the signed session cookie, the way Better Auth does. It needs:
// - E2E_DATABASE_URL: the table owner's connection (migrations run as the owner);
// - BETTER_AUTH_SECRET: the app's secret, to sign the cookie.
// Never point these at a production database: the helpers change the test rows.

export const BUSINESS_ID = 'e2e-biz';
export const ADMIN_ID = 'e2e-admin';
export const USER_ID = 'e2e-user';
export const TIKTOK_SHOP_ID = '00000000-0000-4000-8000-0000000000a1';
export const SHOPEE_SHOP_ID = '00000000-0000-4000-8000-0000000000a2';

// Better Auth prefixes the session cookie with __Secure- when cookies are secure.
const SESSION_COOKIE = '__Secure-better-auth.session_token';

type Query = (text: string, values?: unknown[]) => Promise<unknown>;

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for the end-to-end tests`);
  return value;
};

// Runs statements as the table owner, with one connection for the whole call.
const withOwner = async <T>(run: (query: Query) => Promise<T>): Promise<T> => {
  const pool = new Pool({ connectionString: requireEnv('E2E_DATABASE_URL') });
  const client = await pool.connect();
  try {
    return await run((text, values) => client.query(text, values));
  } finally {
    client.release();
    await pool.end();
  }
};

// Runs the statements in one transaction with the test Business set, so the
// Business's tenant rows pass the row-level security check (Q-FND-2).
const inBusinessTransaction = async (
  query: Query,
  statements: () => Promise<unknown>,
): Promise<void> => {
  await query('begin');
  try {
    await query("select set_config('app.business_id', $1, true)", [
      BUSINESS_ID,
    ]);
    await statements();
    await query('commit');
  } catch (error) {
    await query('rollback');
    throw error;
  }
};

// Creates the test Business once: an Admin, a User, and one shop per platform.
// Safe to run again: existing rows are kept.
export const seedBusiness = () =>
  withOwner(async query => {
    await query(
      `insert into "user" (id, name, email, email_verified, status) values
         ($1, 'E2E Admin', 'e2e-admin@example.com', true, 'active'),
         ($2, 'E2E User', 'e2e-user@example.com', true, 'active')
       on conflict (id) do nothing`,
      [ADMIN_ID, USER_ID],
    );
    await query(
      `insert into organization (id, name, slug, seller_type_code, status)
       values ($1, 'E2E Business', 'e2e-business', 'individual', 'active')
       on conflict (id) do nothing`,
      [BUSINESS_ID],
    );
    await query(
      `insert into member (id, organization_id, user_id, role) values
         ('e2e-member-admin', $1, $2, 'admin'),
         ('e2e-member-user', $1, $3, 'user')
       on conflict (id) do nothing`,
      [BUSINESS_ID, ADMIN_ID, USER_ID],
    );
    await inBusinessTransaction(query, () =>
      query(
        `insert into shop (id, business_id, name, platform_code, status, source_code) values
           ($1, $3, 'E2E TikTok', 'tiktok_shop', 'active', 'manual_entry'),
           ($2, $3, 'E2E Shopee', 'shopee', 'active', 'manual_entry')
         on conflict (id) do nothing`,
        [TIKTOK_SHOP_ID, SHOPEE_SHOP_ID, BUSINESS_ID],
      ),
    );
  });

// Puts the Business's shops back to the start: no connection, both shops active.
export const resetConnections = () =>
  withOwner(query =>
    inBusinessTransaction(query, async () => {
      await query('delete from platform_auth_state where business_id = $1', [
        BUSINESS_ID,
      ]);
      await query('delete from platform_connection where business_id = $1', [
        BUSINESS_ID,
      ]);
      // Starts are limited to 10 per hour per Admin (spec, Security baseline); each
      // test starts its own connections, so the test counter starts again here.
      await query("delete from rate_limit where key like 'connection:start:%'");
      await query("update shop set status = 'active' where business_id = $1", [
        BUSINESS_ID,
      ]);
    }),
  );

// Sets a shop's connection to expired or error, as the refresh job does when a
// token ends or a renewal fails (spec Q-CON-2). The connection must exist first.
export const setConnectionIssue = (
  shopId: string,
  status: 'expired' | 'error',
) =>
  withOwner(query =>
    inBusinessTransaction(query, () =>
      query(
        `update platform_connection
           set status = $2, last_error = $3, last_error_at = now()
         where shop_id = $1 and business_id = $4`,
        [
          shopId,
          status,
          status === 'expired' ? 'authorization_ended' : 'renewal_failed',
          BUSINESS_ID,
        ],
      ),
    ),
  );

// Signs the browser context in as a seeded account, with a new session row.
export const signIn = async (context: BrowserContext, userId: string) => {
  const secret = requireEnv('BETTER_AUTH_SECRET');
  const token = randomBytes(24).toString('base64url');
  const signature = createHmac('sha256', secret).update(token).digest('base64');
  await withOwner(query =>
    query(
      `insert into session (id, token, user_id, expires_at, active_organization_id)
       values ($1, $2, $3, now() + interval '1 day', $4)`,
      [randomBytes(16).toString('hex'), token, userId, BUSINESS_ID],
    ),
  );
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: encodeURIComponent(`${token}.${signature}`),
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
    },
  ]);
};
