import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, Heading, Text } from '@/components/commons';
import { Link } from '@/i18n';
import { cn } from '@/utils';
import type { AttentionCounts } from '@/types';

type AttentionStripProps = {
  counts: AttentionCounts;
  /** The URL params of the period and shop or platform filters, so a card keeps them. */
  periodQuery?: string;
};

const ITEMS = [
  'systemCancelled',
  'claimable',
  'dueSoon',
  'reconciliation',
] as const;

// The needs-attention strip (Q-SAL-11): counts only, never order rows. A card with no count
// yet says "not available yet" instead of 0.
export const AttentionStrip = ({
  counts,
  periodQuery = '',
}: AttentionStripProps) => {
  const t = useTranslations('SalesOverview');

  const hasAlert = ITEMS.some(key => (counts[key] ?? 0) > 0);

  return (
    <Card>
      <Heading level={2} className={hasAlert ? 'text-error-text' : undefined}>
        {t('attention.title')}
      </Heading>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(key => {
          const count = counts[key];
          const body = (
            <>
              <Text size="sm" variant="muted">
                {t(`attention.${key}`)}
                {key === 'systemCancelled' && (
                  <span
                    role="img"
                    aria-label={t('attention.systemCancelledHint')}
                    title={t('attention.systemCancelledHint')}
                    className="ml-xs inline-flex align-middle"
                  >
                    <Info className="size-icon-sm" aria-hidden />
                  </span>
                )}
              </Text>
              <Text size="md">
                {count === null ? t('attention.notAvailable') : count}
              </Text>
            </>
          );
          // A card with a count above 0 is coloured red. Only the system-cancelled card has a list
          // (the orders tab of the Sales page, filtered to status cancelled and cancelled by System), and it keeps the
          // period and shop or platform filters of the page. A card at 0 (or not available) is not a
          // link, so it has no pointer cursor.
          const isAlert = count !== null && count > 0;
          const href = `/sales?${[periodQuery, 'view=orders', 'status=cancelled', 'cancelledBy=System'].filter(Boolean).join('&')}`;
          const cardClass = cn(
            'rounded-lg border p-3',
            isAlert ? 'border-error-text bg-error-soft' : 'border-border',
          );
          return (
            <li key={key} className={cardClass}>
              {key === 'systemCancelled' && isAlert ? (
                <Link href={href} className="block rounded-md hover:opacity-80">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
