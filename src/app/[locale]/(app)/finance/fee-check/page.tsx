import { setRequestLocale } from 'next-intl/server';
import { FeeCheck } from '@/components';
import { CUSTOM_PERIOD } from '@/constants';
import { feeCheckSearchSchema } from '@/schemas';
import { hasPermission, loadFeeCheckForUser, requireAccess } from '@/server';
import type { FeeCheckPage } from '@/types';
import {
  getCustomPeriodRange,
  getPeriodRange,
  parsePeriodMode,
  vietnamToday,
} from '@/utils';

type FeeCheckRouteProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    page?: string;
    pageSize?: string;
  }>;
};

// The fee check (T-144, spec m4-finance Q-FEE-2). Admin only: a person without the Admin role
// sees nothing here. The period is the shared period filter (Q-PER-3), with a custom range from
// `from` and `to`; the list is paginated with `page` and `pageSize`.
const FeeCheckRoute = async ({ params, searchParams }: FeeCheckRouteProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) return null;

  const query = await searchParams;
  const today = vietnamToday(new Date());
  const mode = parsePeriodMode(query.period);
  const range =
    mode === CUSTOM_PERIOD
      ? getCustomPeriodRange(query.from, query.to, today)
      : getPeriodRange(mode, today);

  const search = feeCheckSearchSchema.parse({
    from: range.current.from,
    to: range.current.to,
    page: query.page,
    pageSize: query.pageSize,
  });

  const page: FeeCheckPage = await loadFeeCheckForUser(
    access.session.user.id,
    { from: search.from, to: search.to },
    { page: search.page, pageSize: search.pageSize },
  );
  return <FeeCheck page={page} />;
};

export default FeeCheckRoute;
