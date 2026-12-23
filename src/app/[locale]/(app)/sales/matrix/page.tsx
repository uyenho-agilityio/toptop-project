import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { GrowthMatrix } from '@/components';
import {
  CUSTOM_PERIOD,
  INVENTORY_PAGE_SIZE_DEFAULT,
  INVENTORY_PAGE_SIZES,
} from '@/constants';
import { salesByItemSearchSchema } from '@/schemas';
import {
  loadGrowthMatrixForUser,
  permittedModulesFor,
  requireAccess,
} from '@/server';
import {
  getCustomPeriodRange,
  getModuleRedirect,
  getPeriodRange,
  parsePeriodMode,
  vietnamToday,
} from '@/utils';

type MatrixPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    platform?: string;
    matrixPage?: string;
    matrixPageSize?: string;
  }>;
};

// The growth and margin matrix page (T-142, spec Q-SAL-8). Part of the Sales module, so the same
// access rule as the platform and province pages applies. The growth is against the previous
// period of the period filter (the whole previous month for Monthly, Q-PER-7), as the overview.
const MatrixPage = async ({ params, searchParams }: MatrixPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const modules = await permittedModulesFor(access);
  const target = getModuleRedirect(modules, 'sales');
  if (target === undefined) return null;
  if (target) redirect(`/${target}`);

  const query = await searchParams;
  const today = vietnamToday(new Date());
  const mode = parsePeriodMode(query.period);
  const range =
    mode === CUSTOM_PERIOD
      ? getCustomPeriodRange(query.from, query.to, today)
      : getPeriodRange(mode, today);
  const { platform } = salesByItemSearchSchema.parse({
    platform: query.platform,
  });
  const size = Number(query.matrixPageSize);
  const request = {
    page:
      Number.isInteger(Number(query.matrixPage)) && Number(query.matrixPage) > 0
        ? Number(query.matrixPage)
        : 1,
    pageSize: (INVENTORY_PAGE_SIZES as readonly number[]).includes(size)
      ? size
      : INVENTORY_PAGE_SIZE_DEFAULT,
  };
  const page = await loadGrowthMatrixForUser(
    access.session.user.id,
    { current: range.current, previous: range.previous },
    { platform: platform || undefined },
    request,
  );

  return <GrowthMatrix page={page} />;
};

export default MatrixPage;
