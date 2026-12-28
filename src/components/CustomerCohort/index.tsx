import { useLocale, useTranslations } from 'next-intl';
import { Heading, Text } from '@/components/commons';
import type { Locale } from '@/types';
import { formatMonth } from '@/utils';
import type { CohortSummary } from '@/utils';
import { CohortTable } from './cohort-table';

type CustomerCohortProps = {
  summary: CohortSummary;
  /** The first month with keyed orders; orders before it have no buyer key. */
  keysFrom: string | null;
};

const PLATFORM_LABEL_KEYS = ['tiktok_shop', 'shopee'] as const;

// The customer cohort section (T-150, spec m4-customers Q-CUS-4). The figures come from the
// server summary; nothing is calculated here.
export const CustomerCohort = ({ summary, keysFrom }: CustomerCohortProps) => {
  const t = useTranslations('CustomerCohort');
  const locale = useLocale() as Locale;
  const monthLabel = (month: string) => formatMonth(`${month}-01`, locale);
  const platformLabel = (code: string) =>
    (PLATFORM_LABEL_KEYS as readonly string[]).includes(code)
      ? t(`platform.${code as 'tiktok_shop' | 'shopee'}`)
      : code;
  const productLabel = (sku: string) =>
    sku === 'unknown' ? t('unknownProduct') : sku;

  return (
    <section className="flex flex-col gap-md">
      <Heading level={2} size="lg">
        {t('title')}
      </Heading>
      {keysFrom && (
        <Text size="sm" variant="muted">
          {t('keysFrom', { month: monthLabel(keysFrom) })}
        </Text>
      )}
      {Object.keys(summary.byPlatform).length === 0 && (
        <Text size="sm" variant="muted">
          {t('emptyState')}
        </Text>
      )}
      <Heading level={3} size="md">
        {t('platformTitle')}
      </Heading>
      {Object.entries(summary.byPlatform).map(([platform, rows]) => (
        <div key={`platform-${platform}`}>
          <Heading level={3} size="md">
            {platformLabel(platform)}
          </Heading>
          <CohortTable
            rows={rows}
            rowLabel={row => monthLabel(row.month)}
            caption={platformLabel(platform)}
          />
        </div>
      ))}
      <Heading level={3} size="md">
        {t('productTitle')}
      </Heading>
      {Object.entries(summary.byProduct).map(([platform, products]) => (
        <div key={`product-platform-${platform}`}>
          <Heading level={4} size="sm">
            {platformLabel(platform)}
          </Heading>
          {Object.entries(products).map(([sku, rows]) => (
            <div key={`product-${platform}-${sku}`}>
              <Text size="sm" variant="muted">
                {productLabel(sku)}
              </Text>
              <CohortTable
                rows={rows}
                rowLabel={row => monthLabel(row.month)}
                caption={productLabel(sku)}
              />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
};
