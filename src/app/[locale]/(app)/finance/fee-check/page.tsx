import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FeeCheck } from '@/components';
import { feeCheckSearchSchema } from '@/schemas';
import { hasPermission, loadFeeCheckForUser, requireAccess } from '@/server';
import type { FeeCheckPage } from '@/types';

type FeeCheckPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

// The fee check (T-144, spec m4-finance Q-FEE-2). Admin only: a person without the Admin role
// sees nothing here. The period comes from the URL (from and to, as YYYY-MM-DD).
const FeeCheckRoute = async ({ params, searchParams }: FeeCheckPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) return null;

  const t = await getTranslations('FeeCheck');
  const search = feeCheckSearchSchema.safeParse(await searchParams);
  if (!search.success) return <p>{t('choosePeriod')}</p>;

  const page: FeeCheckPage = await loadFeeCheckForUser(
    access.session.user.id,
    { from: search.data.from, to: search.data.to },
    { page: search.data.page, pageSize: search.data.pageSize },
  );
  return <FeeCheck page={page} />;
};

export default FeeCheckRoute;
