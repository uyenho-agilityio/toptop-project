import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { ClaimList } from '@/components';
import { claimListSearchSchema } from '@/schemas';
import {
  hasPermission,
  loadClaimListForUser,
  loadClaimWindowsForUser,
  permittedModulesFor,
  requireAccess,
} from '@/server';
import { getModuleRedirect } from '@/utils';

type ClaimsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

// The claim list (T-143, spec m4-sales Q-CLM-1 to Q-CLM-8). Part of the Sales module, so the same
// access rule as the platform and province pages applies. The Admin may mark claims and change the
// Response window.
const ClaimsPage = async ({ params, searchParams }: ClaimsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const modules = await permittedModulesFor(access);
  const target = getModuleRedirect(modules, 'sales');
  if (target === undefined) return null;
  if (target) redirect(`/${target}`);

  const query = claimListSearchSchema.parse(await searchParams);
  const userId = access.session.user.id;
  const [page, windows, canEdit] = await Promise.all([
    loadClaimListForUser(userId, query),
    loadClaimWindowsForUser(userId),
    hasPermission(access, 'admin'),
  ]);

  return (
    <ClaimList page={page} query={query} windows={windows} canEdit={canEdit} />
  );
};

export default ClaimsPage;
