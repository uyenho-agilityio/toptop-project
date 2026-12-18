import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { ProvinceSummary } from '@/components';
import { CUSTOM_PERIOD } from '@/constants';
import { provinceSearchSchema } from '@/schemas';
import {
  loadProvinceSummaryForUser,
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

type ProvincePageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    payment?: string;
  }>;
};

// The province page (T-140): failed-delivery and return figures by recipient province. It
// is part of the Sales module, so a person without the Sales grant is sent to their first
// allowed module, as on the module pages. The period and payment come from the URL.
const ProvincePage = async ({ params, searchParams }: ProvincePageProps) => {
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
  const { payment } = provinceSearchSchema.parse({ payment: query.payment });
  const rows = await loadProvinceSummaryForUser(
    access.session.user.id,
    range.current,
    payment,
  );

  return <ProvinceSummary rows={rows} payment={payment} />;
};

export default ProvincePage;
