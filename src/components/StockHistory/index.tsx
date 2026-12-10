'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Select,
  Text,
  type SelectOption,
} from '@/components/commons';
import {
  MANUAL_MOVEMENT_TYPES,
  STOCK_MOVEMENT_REASONS,
  OTHER_REASON,
  type StockMovementReason,
  type StockMovementType,
} from '@/constants';
import {
  listStockMovements,
  reverseStockMovement,
  type StockHistoryPage,
} from '@/services';
import type { StockMovementView } from '@/types';

type StockHistoryProps = {
  skuId: string;
  /** Only an Admin may reverse a line (design Q6). */
  canReverse: boolean;
  /** Changing this number reloads the history, e.g. after a new movement is posted. */
  version: number;
};

const ALL_TYPES = '';

// The movement history of one item and its stock figure (T-72, spec m3-inventory, design
// Q4, Q5). Lines are newest first; the Admin reverses a line with an opposite line.
export const StockHistory = ({
  skuId,
  canReverse,
  version,
}: StockHistoryProps) => {
  const t = useTranslations('StockHistory');
  const tEntry = useTranslations('StockEntry');
  const [page, setPage] = useState<StockHistoryPage | null>(null);
  const [isError, setIsError] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES);
  const [fromDate, setFromDate] = useState('');
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reasonCode, setReasonCode] = useState<StockMovementReason | ''>('');
  const [note, setNote] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listStockMovements(skuId)
        .then(next => {
          setPage(next);
          setIsError(false);
        })
        .catch(() => setIsError(true)),
    [skuId],
  );

  useEffect(() => {
    load();
  }, [load, version]);

  const typeOptions: SelectOption[] = [
    { value: ALL_TYPES, label: t('allTypes') },
    ...MANUAL_MOVEMENT_TYPES.map(type => ({
      value: type,
      label: tEntry(`types.${type}`),
    })),
  ];

  const visible = (page?.movements ?? []).filter(
    line =>
      (typeFilter === ALL_TYPES || line.movementType === typeFilter) &&
      (fromDate === '' || line.effectiveDate >= fromDate),
  );

  const canReverseLine = (line: StockMovementView) =>
    canReverse && !line.reversesMovementId;

  const handleReverse = async (
    event: FormEvent<HTMLFormElement>,
    movementId: string,
  ) => {
    event.preventDefault();
    if (!reasonCode) {
      setReverseError(tEntry('errors.reasonCode'));
      return;
    }
    if (reasonCode === OTHER_REASON && !note.trim()) {
      setReverseError(tEntry('errors.note'));
      return;
    }
    setReverseError(null);
    try {
      await reverseStockMovement(movementId, {
        reasonCode,
        note: note.trim() || undefined,
      });
      setReversingId(null);
      setReasonCode('');
      setNote('');
      await load();
    } catch {
      setReverseError(t('reverseError'));
    }
  };

  if (isError) return <Text variant="error">{t('loadError')}</Text>;
  if (!page) return null;

  const reasonOptions: SelectOption[] = STOCK_MOVEMENT_REASONS.map(reason => ({
    value: reason,
    label: tEntry(`reasons.${reason}`),
  }));

  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-wrap items-end gap-md">
        <Text as="p" className="text-lg font-semibold tabular-nums">
          {t('stock', { value: page.shown })}
        </Text>
        {page.beyondStock > 0 && (
          <Text variant="warning" size="sm">
            {t('beyond', { count: page.beyondStock })}
          </Text>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-md">
        <div className="flex flex-col gap-xs">
          <label
            htmlFor={`${skuId}-type-filter`}
            className="text-sm font-medium"
          >
            {t('type')}
          </label>
          <Select
            id={`${skuId}-type-filter`}
            aria-label={t('type')}
            value={typeFilter}
            options={typeOptions}
            onChange={setTypeFilter}
          />
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${skuId}-from`} className="text-sm font-medium">
            {t('from')}
          </label>
          <Input
            id={`${skuId}-from`}
            type="date"
            aria-label={t('from')}
            value={fromDate}
            onChange={event => setFromDate(event.target.value)}
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <Text variant="muted">{t('empty')}</Text>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-sm font-medium">{t('date')}</th>
              <th className="py-sm font-medium">{t('type')}</th>
              <th className="py-sm text-right font-medium">{t('quantity')}</th>
              <th className="py-sm font-medium">{t('reason')}</th>
              <th className="py-sm font-medium" aria-label={t('actions')} />
            </tr>
          </thead>
          <tbody>
            {visible.map(line => (
              <tr key={line.id} className="border-t border-border align-top">
                <td className="py-sm">{line.effectiveDate}</td>
                <td className="py-sm">
                  {t(`types.${line.movementType as StockMovementType}`)}
                </td>
                <td className="py-sm text-right tabular-nums">
                  {line.quantity > 0 ? `+${line.quantity}` : `${line.quantity}`}
                </td>
                <td className="py-sm">
                  {line.reasonCode
                    ? tEntry(
                        `reasons.${line.reasonCode as StockMovementReason}`,
                      )
                    : line.reversesMovementId
                      ? t('reversed')
                      : ''}
                  {line.note && (
                    <Text variant="muted" size="sm">
                      {line.note}
                    </Text>
                  )}
                </td>
                <td className="py-sm">
                  {canReverseLine(line) && reversingId !== line.id && (
                    <Button
                      variant="secondary"
                      fill="outline"
                      size="sm"
                      onClick={() => {
                        setReversingId(line.id);
                        setReverseError(null);
                      }}
                    >
                      {t('reverse')}
                    </Button>
                  )}
                  {reversingId === line.id && (
                    <form
                      className="flex flex-col gap-sm"
                      onSubmit={event => handleReverse(event, line.id)}
                      noValidate
                    >
                      <Select
                        aria-label={tEntry('reason')}
                        value={reasonCode}
                        options={[
                          { value: '', label: tEntry('reason') },
                          ...reasonOptions,
                        ]}
                        onChange={value =>
                          setReasonCode(value as StockMovementReason)
                        }
                      />
                      {reasonCode === OTHER_REASON && (
                        <Input
                          aria-label={tEntry('note')}
                          value={note}
                          onChange={event => setNote(event.target.value)}
                        />
                      )}
                      {reverseError && (
                        <Text variant="error" size="sm">
                          {reverseError}
                        </Text>
                      )}
                      <div className="flex gap-sm">
                        <Button type="submit" size="sm">
                          {t('confirmReversal')}
                        </Button>
                        <Button
                          variant="secondary"
                          fill="outline"
                          size="sm"
                          onClick={() => setReversingId(null)}
                        >
                          {tEntry('cancel')}
                        </Button>
                      </div>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};
