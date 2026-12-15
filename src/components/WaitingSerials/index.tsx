'use client';

import { useTranslations } from 'next-intl';
import { Text } from '@/components/commons';
import { useWaitingSerials } from '@/hooks';
import { WaitingSerialRow } from './WaitingSerialRow';

// The Inventory tab's list of order lines still missing serials (T-136, Q-TRK-5). The stock of
// such an order deducts only once every unit has its serial, so this list counts the units
// still waiting and warns about them.
export const WaitingSerials = () => {
  const t = useTranslations('WaitingSerials');
  const { lines, units, isLoading, isFailed, isSaving, saveFailed, assign } =
    useWaitingSerials();

  if (isLoading) return null;
  if (isFailed) return <Text>{t('loadFailed')}</Text>;
  if (lines.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 rounded-md border border-border p-4">
      <div className="flex flex-col">
        <Text>{t('title')}</Text>
        <Text size="sm" variant="warning">
          {t('summary', { count: units })}
        </Text>
      </div>
      {saveFailed && <Text variant="error">{t('failed')}</Text>}
      {lines.map(line => (
        <WaitingSerialRow
          key={`${line.orderLineId}|${line.skuId}`}
          line={line}
          isSaving={isSaving}
          onAssign={assign}
        />
      ))}
    </section>
  );
};
