import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { SalesPlatforms } from '@/components';
import { CUSTOM_PERIOD } from '@/constants';
import { salesByItemSearchSchema } from '@/schemas';
import {
  loadSalesByItemForUser,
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

type PlatformsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    platform?: string;
  }>;
};

// The Platforms page (T-50): revenue and profit by inventory item, and the platform
// comparison. Part of the Sales module, so the same access rule as the province page applies.
const PlatformsPage = async ({ params, searchParams }: PlatformsPageProps) => {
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
  const page = await loadSalesByItemForUser(
    access.session.user.id,
    range.current,
    { platform: platform || undefined },
  );

  return <SalesPlatforms page={page} />;
};

export default PlatformsPage;
