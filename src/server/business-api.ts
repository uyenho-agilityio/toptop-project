import 'server-only';

import { businessInputSchema } from '@/schemas';
import { assertSystemAdmin, createBusiness } from './business';
import { createDb } from './database';
import { getServerEnv } from './env';
import { InvitationError } from './invitations';

// The Business creation API (T-124). Runs for an account that has passed
// `withAccess`; only the System Admin may create a Business.

const json = (body: unknown, status = 200) => Response.json(body, { status });

// Turns a refused request into the HTTP status the API answers.
const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InvitationError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

export const createBusinessRoute = (
  userId: string,
  isSystemAdmin: boolean,
  request: Request,
) =>
  answer(async () => {
    // Refused before the body or the database is touched (spec Q-SYS-1).
    assertSystemAdmin(isSystemAdmin);

    const parsed = businessInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        { error: 'Enter a Business name and a valid email for its Admin' },
        400,
      );

    const env = getServerEnv();
    const created = await createBusiness(createDb(env.DATABASE_URL), {
      name: parsed.data.name,
      adminEmail: parsed.data.adminEmail,
      isSystemAdmin,
      systemAdminUserId: userId,
      appUrl: env.BETTER_AUTH_URL,
      now: new Date(),
    });
    return json(
      {
        business: {
          id: created.business.id,
          name: created.business.name,
          status: created.business.status,
        },
        invitation: {
          id: created.invitation.id,
          email: created.invitation.email,
          status: 'invited',
          expiresAt: created.invitation.expiresAt.toISOString(),
        },
        link: created.link,
      },
      201,
    );
  });
