'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useId, useState, type SyntheticEvent } from 'react';
import { Button, Input, Text } from '@/components/commons';
import { useSerialLookup } from '@/hooks';

// The serial box on the inventory page (T-136, spec m3-inventory Q-TRK-5). Type a serial or
// IMEI to see where the unit came from, when it arrived, and which order sold it.
export const SerialLookup = () => {
  const t = useTranslations('SerialLookup');
  const inputId = useId();
  const [serial, setSerial] = useState('');
  const { lookup, result, notFound, isFailed, isSearching } = useSerialLookup();

  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = serial.trim();
      if (trimmed === '') return;
      void lookup(trimmed);
    },
    [lookup, serial],
  );

  const handleChange = useCallback(
    (event: { target: { value: string } }) => setSerial(event.target.value),
    [],
  );

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
        <label htmlFor={inputId} className="flex flex-col gap-1">
          <Text size="sm">{t('label')}</Text>
          <Input
            id={inputId}
            aria-label={t('label')}
            placeholder={t('placeholder')}
            value={serial}
            onChange={handleChange}
          />
        </label>
        <Button type="submit" disabled={isSearching}>
          {t('search')}
        </Button>
      </form>
      {notFound && <Text>{t('notFound')}</Text>}
      {isFailed && <Text>{t('failed')}</Text>}
      {result && (
        <div className="grid grid-cols-2 gap-2">
          <Text variant="muted">{t('product')}</Text>
          <Text>{result.productName}</Text>
          <Text variant="muted">{t('receivedOn')}</Text>
          <Text>{result.receivedOn}</Text>
          <Text variant="muted">{t('status')}</Text>
          <Text>{t(`status_${result.status}`)}</Text>
          <Text variant="muted">{t('order')}</Text>
          <Text>{result.orderNumber ?? t('notSold')}</Text>
        </div>
      )}
    </div>
  );
};
