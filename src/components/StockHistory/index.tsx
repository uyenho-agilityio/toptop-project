'use client';

import { useTranslations } from 'next-intl';
import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import {
  Button,
  Input,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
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
  /** Called after a line is reversed, so the owner can refresh the stock figure it shows. */
  onReversed?: () => void;
  /** Shown as the heading, together with the history, once the history has loaded. */
  itemName?: string;
  /** A history the caller has already loaded; shown at once, without a second request. */
  initialPage?: StockHistoryPage;
};

const ALL_TYPES = '';

// The movement history of one item and its stock figure (T-72, spec m3-inventory, design
// Q4, Q5). Lines are newest first; the Admin reverses a line with an opposite line.
export const StockHistory = ({
  skuId,
  canReverse,
  version,
  onReversed,
  itemName,
  initialPage,
}: StockHistoryProps) => {
  const t = useTranslations('StockHistory');
  const tEntry = useTranslations('StockEntry');
  const [page, setPage] = useState<StockHistoryPage | null>(
    initialPage ?? null,
  );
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

  // The first render uses the history it was given; later versions reload it.
  useEffect(() => {
    if (initialPage && version === 0) return;
    load();
  }, [initialPage, load, version]);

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

  // A line is reversed once; the server refuses a second reversal (T-72), so the button is
  // hidden for a line that already has a reversal line pointing at it.
  const reversedIds = new Set(
    (page?.movements ?? [])
      .map(line => line.reversesMovementId)
      .filter((id): id is string => id !== null),
  );
  const canReverseLine = (line: StockMovementView) =>
    canReverse && !line.reversesMovementId && !reversedIds.has(line.id);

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
      onReversed?.();
    } catch {
      setReverseError(t('reverseError'));
    }
  };

  // The heading and the history appear together: nothing shows until the history has loaded.
  const heading = itemName ? (
    <h2 className="text-lg font-semibold">{itemName}</h2>
  ) : null;
  if (isError)
    return (
      <>
        {heading}
        <Text variant="error">{t('loadError')}</Text>
      </>
    );
  if (!page) return null;

  const reasonOptions: SelectOption[] = STOCK_MOVEMENT_REASONS.map(reason => ({
    value: reason,
    label: tEntry(`reasons.${reason}`),
  }));

  return (
    <section className="flex flex-col gap-md">
      {heading}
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
        <Table className="w-full text-sm">
          <TableHead>
            <TableRow className="text-left text-muted-foreground">
              <TableHeaderCell className="py-sm font-medium">
                {t('date')}
              </TableHeaderCell>
              <TableHeaderCell className="py-sm font-medium">
                {t('type')}
              </TableHeaderCell>
              <TableHeaderCell className="py-sm text-right font-medium">
                {t('quantity')}
              </TableHeaderCell>
              <TableHeaderCell className="py-sm font-medium">
                {t('reason')}
              </TableHeaderCell>
              <TableHeaderCell
                className="py-sm font-medium"
                aria-label={t('actions')}
              />
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map(line => (
              <Fragment key={line.id}>
                <TableRow className="border-t border-border align-top">
                  <TableCell className="py-sm">{line.effectiveDate}</TableCell>
                  <TableCell className="py-sm">
                    {t(`types.${line.movementType as StockMovementType}`)}
                  </TableCell>
                  <TableCell className="py-sm text-right tabular-nums">
                    {line.quantity > 0
                      ? `+${line.quantity}`
                      : `${line.quantity}`}
                  </TableCell>
                  <TableCell className="py-sm">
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
                  </TableCell>
                  <TableCell className="py-sm">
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
                  </TableCell>
                </TableRow>
                {reversingId === line.id && (
                  <TableRow className="border-t border-border">
                    <TableCell colSpan={5} className="py-sm">
                      <form
                        className="flex flex-wrap items-center gap-sm"
                        onSubmit={event => handleReverse(event, line.id)}
                        noValidate
                      >
                        <div className="min-w-56">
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
                        </div>
                        {reasonCode === OTHER_REASON && (
                          <Input
                            aria-label={tEntry('note')}
                            value={note}
                            onChange={event => setNote(event.target.value)}
                          />
                        )}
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
                        {reverseError && (
                          <Text variant="error" size="sm">
                            {reverseError}
                          </Text>
                        )}
                      </form>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
};
