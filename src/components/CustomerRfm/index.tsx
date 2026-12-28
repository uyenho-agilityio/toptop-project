import { useTranslations } from 'next-intl';
import { Heading, Text } from '@/components/commons';
import type { ClvEstimate, RfmPlatformSummary } from '@/utils';
import { ClvCard } from './clv-card';
import { SegmentTable } from './segment-table';

type CustomerRfmProps = {
  rfm: RfmPlatformSummary[];
  clv: { platform: string; estimate: ClvEstimate }[];
};

const PLATFORM_LABEL_KEYS = ['tiktok_shop', 'shopee'] as const;

// The RFM segments and CLV section (T-151, spec m4-customers Q-CUS-5 to Q-CUS-7). The figures come
// from the server; nothing is calculated here. No buyer key is passed in or shown.
export const CustomerRfm = ({ rfm, clv }: CustomerRfmProps) => {
  const t = useTranslations('CustomerRfm');
  const platformLabel = (code: string) =>
    (PLATFORM_LABEL_KEYS as readonly string[]).includes(code)
      ? t(`platform.${code as 'tiktok_shop' | 'shopee'}`)
      : code;

  return (
    <section className="flex flex-col gap-md">
      <Heading level={2} size="lg">
        {t('title')}
      </Heading>
      {rfm.length === 0 && (
        <Text size="sm" variant="muted">
          {t('emptyState')}
        </Text>
      )}
      {rfm.map(summary => (
        <div key={`rfm-${summary.platform}`}>
          <Heading level={3} size="md">
            {platformLabel(summary.platform)}
          </Heading>
          {summary.littleData && (
            <Text size="sm" variant="muted">
              {t('littleData')}
            </Text>
          )}
          <SegmentTable
            summary={summary}
            caption={platformLabel(summary.platform)}
          />
        </div>
      ))}
      {clv.length > 0 && (
        <Heading level={3} size="md">
          {t('clvTitle')}
        </Heading>
      )}
      {clv.map(row => (
        <ClvCard
          key={`clv-${row.platform}`}
          platformLabel={platformLabel(row.platform)}
          estimate={row.estimate}
        />
      ))}
    </section>
  );
};
