import {
  FileChartColumn,
  Package,
  ShoppingCart,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { ComingSoon, MetricCard } from '@/components';
import {
  APP_MODULES,
  DEFAULT_LOCALE,
  LOCALES,
  SAMPLE_OVERVIEW_METRICS,
} from '@/constants';
import { permittedModulesFor, requireAccess } from '@/server';
import type { Locale, MetricName, ModuleCode } from '@/types';
import {
  compareMetrics,
  formatMoneyCompact,
  formatNumber,
  getModuleRedirect,
} from '@/utils';

type ModulePageProps = {
  params: Promise<{ locale: string; module: string }>;
};

const isModuleCode = (code: string): code is ModuleCode =>
  (APP_MODULES as readonly string[]).includes(code);

export const generateStaticParams = () =>
  APP_MODULES.map(module => ({ module }));

type OverviewCard = {
  metric: MetricName;
  label: 'orders' | 'revenue' | 'profit' | 'cost';
  icon: LucideIcon;
  /** The module the card opens, and must be allowed to open. */
  module: ModuleCode;
  isMoney: boolean;
};

const OVERVIEW_CARDS: readonly OverviewCard[] = [
  {
    metric: 'orderCount',
    label: 'orders',
    icon: ShoppingCart,
    module: 'sales',
    isMoney: false,
  },
  {
    metric: 'netRevenue',
    label: 'revenue',
    icon: Wallet,
    module: 'sales',
    isMoney: true,
  },
  {
    metric: 'profit',
    label: 'profit',
    icon: FileChartColumn,
    module: 'finance',
    isMoney: true,
  },
  {
    metric: 'cost',
    label: 'cost',
    icon: Package,
    module: 'finance',
    isMoney: true,
  },
];

type OverviewProps = {
  locale: Locale;
  modules: readonly ModuleCode[];
};

// The Overview's key numbers, from the fixed demo set until orders sync (M2).
const Overview = async ({ locale, modules }: OverviewProps) => {
  const t = await getTranslations('Overview');
  const comparison = compareMetrics(
    SAMPLE_OVERVIEW_METRICS.current,
    SAMPLE_OVERVIEW_METRICS.previous,
  );

  return (
    <div className="grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-4">
      {OVERVIEW_CARDS.map(card => {
        const { current, change } = comparison[card.metric];
        const isMissing = typeof current !== 'number';
        return (
          <MetricCard
            key={card.metric}
            label={t(card.label)}
            icon={card.icon}
            value={isMissing ? null : current}
            missingReason={isMissing ? current.reason : 'notSynced'}
            format={(value: number) =>
              card.isMoney
                ? formatMoneyCompact(value, locale)
                : formatNumber(value, locale)
            }
            change={change}
            sub={t('platforms')}
            explanation={t(`${card.label}Hint`)}
            href={`/${card.module}`}
            isOpen={modules.includes(card.module)}
          />
        );
      })}
    </div>
  );
};

// Every module opens a "coming soon" page until it ships (Q-FND-7); the
// Overview shows its key numbers. A module the person may not open (no grant,
// or Tax for a User) is not shown: they go to their first allowed module
// instead (spec "Edge cases"). With no module at all, the shell shows its
// no-access state.
const ModulePage = async ({ params }: ModulePageProps) => {
  const { locale, module } = await params;
  if (!isModuleCode(module)) notFound();
  setRequestLocale(locale);
  const access = await requireAccess();
  const modules = await permittedModulesFor(access);
  const target = getModuleRedirect(modules, module);
  // No module at all: the shell shows its no-access state. Otherwise redirect.
  if (target === undefined) return null;
  if (target) redirect(`/${target}`);

  if (module === 'overview') {
    return (
      <Overview
        locale={hasLocale(LOCALES, locale) ? locale : DEFAULT_LOCALE}
        modules={modules}
      />
    );
  }

  const t = await getTranslations('Shell');
  return (
    <ComingSoon
      title={t(`modules.${module}`)}
      status={t('comingSoonTitle')}
      body={t('comingSoonBody')}
    />
  );
};

export default ModulePage;
