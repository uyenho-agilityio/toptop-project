'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Text } from '@/components/commons';
import { getExpirySummary } from '@/services';

// The count of items with a lot expiring within the warning window, shown on the inventory tab
// (T-68, spec m3-inventory Q-TRK-3). It shows nothing when no item is close to expiry.
export const ExpiryNotice = () => {
  const t = useTranslations('ExpiryNotice');
  const [summary, setSummary] = useState<{
    expiringItems: number;
    warnDays: number;
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    getExpirySummary()
      .then(view => {
        if (isCurrent) setSummary(view);
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, []);

  if (!summary || summary.expiringItems === 0) return null;

  return (
    <Text variant="error" size="sm">
      {t('message', {
        count: summary.expiringItems,
        days: summary.warnDays,
      })}
    </Text>
  );
};
