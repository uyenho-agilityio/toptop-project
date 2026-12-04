import 'server-only';

import { sql } from 'drizzle-orm';
import { SAMPLE_ACCOUNTS, SAMPLE_BUSINESSES, SAMPLE_SHOPS } from '@/constants';
import type { TenantDatabase } from '../database/scope';
import {
  member,
  memberPermission,
  organization,
  shop,
  user,
} from '../database/tables';

// Inserts the sample dataset (T-134) in one transaction. Ids are fixed, and every
// insert uses onConflictDoNothing, so running it again adds nothing (spec
// "Sample data and test accounts"). Grants and shops are tenant rows: each
// Business is set as the transaction's Business first, so RLS accepts them.
export const seedSampleData = async (
  db: TenantDatabase,
  nodeEnv: string | undefined,
) => {
  // Allow-list, not a block-list: only a local development or test run seeds.
  // Any other value, or none, refuses, so a deployment that forgets NODE_ENV
  // cannot receive the sample accounts.
  if (nodeEnv !== 'development' && nodeEnv !== 'test')
    throw new Error(
      'The sample data seed runs only when NODE_ENV is development or test.',
    );

  await db.transaction(async tx => {
    await tx
      .insert(organization)
      .values(SAMPLE_BUSINESSES.map(business => ({ ...business })))
      .onConflictDoNothing();

    await tx
      .insert(user)
      .values(
        SAMPLE_ACCOUNTS.map(account => ({
          id: account.userId,
          name: account.name,
          email: account.email,
          emailVerified: true,
        })),
      )
      .onConflictDoNothing();

    const members = SAMPLE_ACCOUNTS.filter(
      account => account.memberId !== null && account.businessId !== null,
    );
    await tx
      .insert(member)
      .values(
        members.map(account => ({
          id: account.memberId as string,
          organizationId: account.businessId as string,
          userId: account.userId,
          role: account.role === 'admin' ? 'admin' : 'user',
        })),
      )
      .onConflictDoNothing();

    for (const business of SAMPLE_BUSINESSES) {
      await tx.execute(
        sql`select set_config('app.business_id', ${business.id}, true)`,
      );

      const shops = SAMPLE_SHOPS.filter(row => row.businessId === business.id);
      if (shops.length > 0)
        await tx
          .insert(shop)
          .values(shops.map(row => ({ ...row })))
          .onConflictDoNothing();

      const grants = members
        .filter(account => account.businessId === business.id)
        .flatMap(account =>
          account.modules.map(moduleCode => ({
            businessId: business.id,
            memberId: account.memberId as string,
            moduleCode,
            levelCode: 'view',
          })),
        );
      if (grants.length > 0)
        await tx.insert(memberPermission).values(grants).onConflictDoNothing();
    }
  });
};
