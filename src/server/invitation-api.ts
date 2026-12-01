import 'server-only';

import { invitationInputSchema } from '@/schemas';
import type { InvitationView } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import {
  createInvitation,
  InvitationError,
  invitationScopeFor,
  listInvitations,
  revokeInvitation,
} from './invitations';

// The invitation API (T-11). Each function runs for an account that has
// already passed `withAccess`; it resolves the Business, runs the Business-
// scoped service and turns its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InvitationError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const listInvitationsRoute = (userId: string) =>
  answer(async () => {
    const invitations = await withDb(async db =>
      listInvitations(db, await invitationScopeFor(db, userId), new Date()),
    );
    return json({ invitations });
  });

export const createInvitationRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = invitationInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return json({ error: 'Enter a valid email' }, 400);

    const { BETTER_AUTH_URL } = getServerEnv();
    const created = await withDb(async db =>
      createInvitation(db, await invitationScopeFor(db, userId), {
        email: parsed.data.email,
        appUrl: BETTER_AUTH_URL,
        now: new Date(),
      }),
    );
    const invitation: InvitationView = {
      id: created.invitation.id,
      email: created.invitation.email,
      status: 'invited',
      expiresAt: created.invitation.expiresAt.toISOString(),
    };
    return json({ invitation, link: created.link }, 201);
  });

export const revokeInvitationRoute = (userId: string, invitationId: string) =>
  answer(async () => {
    const invitation = await withDb(async db =>
      revokeInvitation(
        db,
        await invitationScopeFor(db, userId),
        invitationId,
        new Date(),
      ),
    );
    return json({ invitation });
  });

// The invitations of the signed-in Admin's Business, for the members page.
export const loadInvitations = (userId: string) =>
  withDb(async db =>
    listInvitations(db, await invitationScopeFor(db, userId), new Date()),
  );
