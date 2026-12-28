import { useLocale, useTranslations } from 'next-intl';
import { Heading, Text } from '@/components/commons';
import { CLV_MIN_KEYED_DAYS } from '@/constants';
import type { Locale } from '@/types';
import { formatMoney, formatNumber, type ClvEstimate } from '@/utils';

type ClvCardProps = {
  platformLabel: string;
  estimate: ClvEstimate;
};

// The CLV of one platform with its inputs, labelled as an estimate (spec m4-customers Q-CUS-6).
// When there is not enough history, it says why instead of showing a number.
export const ClvCard = ({ platformLabel, estimate }: ClvCardProps) => {
  const t = useTranslations('CustomerRfm');
  const locale = useLocale() as Locale;

  return (
    <div className="flex flex-col gap-sm">
      <Heading level={4} size="sm">
        {platformLabel}
      </Heading>
      {estimate.available ? (
        <>
          <Text size="sm" variant="muted">
            {t('clv.estimate')}
          </Text>
          <Text>{formatMoney(estimate.value, locale)}</Text>
          <Text size="sm" variant="muted">
            {t('clv.perBuyer')}
          </Text>
          <div className="flex justify-between">
            <Text size="sm" variant="muted">
              {t('clv.buyers')}
            </Text>
            <Text size="sm">
              {formatNumber(estimate.inputs.buyers, locale)}
            </Text>
          </div>
          <div className="flex justify-between">
            <Text size="sm" variant="muted">
              {t('clv.averageOrderValue')}
            </Text>
            <Text size="sm">
              {formatMoney(estimate.inputs.averageOrderValue, locale)}
            </Text>
          </div>
          <div className="flex justify-between">
            <Text size="sm" variant="muted">
              {t('clv.ordersPerYear')}
            </Text>
            <Text size="sm">
              {formatNumber(estimate.inputs.ordersPerBuyerPerYear, locale, 1)}
            </Text>
          </div>
          <div className="flex justify-between">
            <Text size="sm" variant="muted">
              {t('clv.lifetime')}
            </Text>
            <Text size="sm">
              {formatNumber(estimate.inputs.lifetimeYears, locale, 2)}
            </Text>
          </div>
          <div className="flex justify-between">
            <Text size="sm" variant="muted">
              {t('clv.keyedDays')}
            </Text>
            <Text size="sm">
              {formatNumber(estimate.inputs.keyedDays, locale)}
            </Text>
          </div>
        </>
      ) : (
        <>
          <Text>{t('clv.notYet')}</Text>
          <Text size="sm" variant="muted">
            {estimate.reason === 'short-history'
              ? t('clv.shortHistory', {
                  min: CLV_MIN_KEYED_DAYS,
                  days: estimate.keyedDays,
                })
              : t('clv.noRepeat')}
          </Text>
        </>
      )}
    </div>
  );
};
