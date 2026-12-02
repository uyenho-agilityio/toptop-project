import 'server-only';

import { eq } from 'drizzle-orm';
import {
  BUSINESS_ADMIN_ROLE,
  BUSINESS_STATUS_ACTIVE,
  INVITATION_RATE_LIMIT,
  INVITATION_STORED_STATUS,
  INVITATION_TTL_DAYS,
} from '@/constants';
import type { TenantDatabase } from './database';
import { invitation, member, organization, user } from './database/tables';
import {
  bumpCounter,
  createInvitationToken,
  hashToken,
  InvitationError,
} from './invitations';

const DAY_MS = 24 * 60 * 60 * 1000;

export type CreateBusinessInput = {
  name: string;
  adminEmail: string;
  /** Whether the caller is the System Admin (spec Q-SYS-1). */
  isSystemAdmin: boolean;
  /** The System Admin's user id, recorded as the inviter of the Admin invitation. */
  systemAdminUserId: string;
  /** The app's public URL, for the invitation link. */
  appUrl: string;
  now: Date;
};

export type CreatedBusiness = {
  business: typeof organization.$inferSelect;
  invitation: typeof invitation.$inferSelect;
  link: string;
};

// Only the System Admin creates Businesses (spec Q-SYS-1). Anyone else is 403.
export const assertSystemAdmin = (isSystemAdmin: boolean) => {
  if (!isSystemAdmin)
    throw new InvitationError(
      403,
      'Only the System Admin can create a Business',
    );
};

// A slug from the name: lowercase ASCII words joined by dashes. Vietnamese
// diacritics are removed, so "Tiệm Lan" becomes "tiem-lan".
const slugify = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'business';

// Postgres unique violation (23505), possibly wrapped by Drizzle.
const isUniqueViolation = (error: unknown) => {
  const code = (error as { code?: string; cause?: { code?: string } })?.code;
  const causeCode = (error as { cause?: { code?: string } })?.cause?.code;
  return code === '23505' || causeCode === '23505';
};

// Creates a Business and its single Admin invitation (T-124, spec Q-SYS-4).
// The Admin is invited, not added: the invitee joins with role admin when
// they accept (T-12). This runs in the auth layer, like `acceptInvitation`
// (data model decision D-1): the System Admin is not a member of the new
// Business, so the Business-scoped helper cannot run it. The caller must check
// `assertSystemAdmin` first. Refusals are 409 and roll back everything.
export const createBusiness = (
  db: TenantDatabase,
  {
    name,
    adminEmail,
    isSystemAdmin,
    systemAdminUserId,
    appUrl,
    now,
  }: CreateBusinessInput,
): Promise<CreatedBusiness> => {
  const email = adminEmail.toLowerCase();

  return db.transaction(async tx => {
    assertSystemAdmin(isSystemAdmin);

    // The same limit as invitations (Q-SEC-4): counted per System Admin, and a
    // refused attempt rolls back with the transaction.
    const count = await bumpCounter(
      tx,
      `business:create:${systemAdminUserId}`,
      now,
      INVITATION_RATE_LIMIT.window,
    );
    if (count > INVITATION_RATE_LIMIT.max)
      throw new InvitationError(
        429,
        'Too many Businesses created. Try again in an hour.',
      );

    const [sameName] = await tx
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.name, name))
      .limit(1);
    if (sameName)
      throw new InvitationError(
        409,
        'A Business with this name already exists',
      );

    // One Admin per Business, and one Business per account (T-12): an account
    // that is already a member cannot be the Admin of a new Business.
    const [adminAccount] = await tx
      .select({ id: member.id })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(eq(user.email, email))
      .limit(1);
    if (adminAccount)
      throw new InvitationError(
        409,
        'This account already belongs to a Business',
      );

    const [business] = await tx
      .insert(organization)
      .values({
        id: crypto.randomUUID(),
        name,
        slug: `${slugify(name)}-${crypto.randomUUID().slice(0, 8)}`,
        status: BUSINESS_STATUS_ACTIVE,
      })
      .returning()
      .catch(error => {
        if (isUniqueViolation(error))
          throw new InvitationError(
            409,
            'A Business with this name already exists',
          );
        throw error;
      });

    const token = createInvitationToken();
    const [row] = await tx
      .insert(invitation)
      .values({
        id: crypto.randomUUID(),
        organizationId: business.id,
        email,
        role: BUSINESS_ADMIN_ROLE,
        status: INVITATION_STORED_STATUS.invited,
        expiresAt: new Date(now.getTime() + INVITATION_TTL_DAYS * DAY_MS),
        inviterId: systemAdminUserId,
        tokenHash: await hashToken(token),
      })
      .returning();

    return {
      business,
      invitation: row,
      link: `${appUrl.replace(/\/+$/, '')}/invite/${token}`,
    };
  });
};
