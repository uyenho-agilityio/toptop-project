import { useTranslations } from 'next-intl';
import { Heading } from '@/components/commons';
import { MetricCard } from '@/components/MetricCard';
import { useFormat } from '@/hooks';
import { isAttentionStripHidden } from '@/utils';
import type {
  AttentionCounts,
  SalesOverviewChanges,
  SalesOverviewSummary,
} from '@/types';
import { AttentionStrip } from './attention-strip';

type SalesOverviewProps = {
  summary: SalesOverviewSummary;
  attention: AttentionCounts;
  /** The change of each card against the previous period; a card without one shows none. */
  changes?: SalesOverviewChanges;
  /** The period and shop or platform filters of the URL, kept by the attention card link. */
  periodQuery?: string;
};

const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

// The Sales overview (T-48, spec m4-sales.md Q-SAL-1 and Q-SAL-11). Figures come from the
// summary and counts the server gives; nothing is calculated here.
export const SalesOverview = ({
  summary,
  attention,
  changes = {},
  periodQuery = '',
}: SalesOverviewProps) => {
  const t = useTranslations('SalesOverview');
  const { formatMoneyCompact, formatNumber } = useFormat();

  const money = {
    format: formatMoneyCompact,
    missingReason: 'notSynced' as const,
  };
  const count = { format: formatNumber, missingReason: 'notSynced' as const };
  const percent = {
    format: formatPercent,
    missingReason: 'notSynced' as const,
  };

  return (
    <section className="flex flex-col gap-6">
      <Heading level={1}>{t('title')}</Heading>
      {isAttentionStripHidden(attention) ? null : (
        <AttentionStrip counts={attention} periodQuery={periodQuery} />
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard
          label={t('cards.grossSales')}
          value={summary.grossSales}
          change={changes.grossSales}
          explanation={t('explanations.grossSales')}
          href="/sales"
          isOpen
          className="p-md"
          {...money}
        />
        <MetricCard
          label={t('cards.netRevenue')}
          value={summary.netRevenue}
          change={changes.netRevenue}
          explanation={t('explanations.netRevenue')}
          href="/sales"
          isOpen
          className="p-md"
          {...money}
        />
        <MetricCard
          label={t('cards.averageOrderValue')}
          value={summary.averageOrderValue}
          change={changes.averageOrderValue}
          explanation={t('explanations.averageOrderValue')}
          href="/sales"
          isOpen
          className="p-md"
          {...money}
        />
        <MetricCard
          label={t('cards.totalOrders')}
          value={summary.totalOrders}
          change={changes.totalOrders}
          explanation={t('explanations.totalOrders')}
          href="/sales"
          isOpen
          className="p-md"
          {...count}
        />
        <MetricCard
          label={t('cards.completedOrders')}
          value={summary.completedOrders}
          change={changes.completedOrders}
          explanation={t('explanations.completedOrders')}
          href="/sales"
          isOpen
          className="p-md"
          {...count}
        />
        <MetricCard
          label={t('cards.cancelledOrders')}
          value={summary.cancelledOrders}
          change={changes.cancelledOrders}
          explanation={t('explanations.cancelledOrders')}
          href="/sales"
          isOpen
          className="p-md"
          {...count}
        />
        <MetricCard
          label={t('cards.returnedOrders')}
          value={summary.returnedOrders}
          change={changes.returnedOrders}
          explanation={t('explanations.returnedOrders')}
          href="/sales"
          isOpen
          className="p-md"
          {...count}
        />
        <MetricCard
          label={t('cards.completionRate')}
          value={summary.completionRate}
          change={changes.completionRate}
          explanation={t('explanations.completionRate')}
          href="/sales"
          isOpen
          className="p-md"
          {...percent}
        />
        <MetricCard
          label={t('cards.cancellationRate')}
          value={summary.cancellationRate}
          change={changes.cancellationRate}
          explanation={t('explanations.cancellationRate')}
          href="/sales"
          isOpen
          className="p-md"
          {...percent}
        />
        <MetricCard
          label={t('cards.returnRate')}
          value={summary.returnRate}
          change={changes.returnRate}
          explanation={t('explanations.returnRate')}
          href="/sales"
          isOpen
          className="p-md"
          {...percent}
        />
      </div>
    </section>
  );
};
