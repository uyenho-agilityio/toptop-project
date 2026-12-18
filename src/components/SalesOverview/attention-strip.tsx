import { useTranslations } from 'next-intl';
import { Card, Heading, Text } from '@/components/commons';
import { Link } from '@/i18n';
import type { AttentionCounts } from '@/types';

type AttentionStripProps = {
  counts: AttentionCounts;
};

const ITEMS = [
  'systemCancelled',
  'claimable',
  'dueSoon',
  'reconciliation',
] as const;

// The needs-attention strip (Q-SAL-11): counts only, never order rows. A card with no count
// yet says "not available yet" instead of 0.
export const AttentionStrip = ({ counts }: AttentionStripProps) => {
  const t = useTranslations('SalesOverview');

  return (
    <Card>
      <Heading level={2}>{t('attention.title')}</Heading>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(key => {
          const count = counts[key];
          const body = (
            <>
              <Text size="sm" variant="muted">
                {t(`attention.${key}`)}
              </Text>
              <Text size="md">
                {count === null ? t('attention.notAvailable') : count}
              </Text>
            </>
          );
          // Only a card whose list exists links to it. The order list has no "cancelled by"
          // filter yet, so the system-cancelled card opens all cancelled orders.
          return (
            <li key={key} className="rounded-lg border border-border p-3">
              {key === 'systemCancelled' ? (
                <Link href="/sales?status=cancelled">{body}</Link>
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
