'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Button,
  Select,
  TableCell,
  TableRow,
  Text,
  Textarea,
} from '@/components/commons';
import { RETURN_DAMAGE_REASONS } from '@/constants';
import type { ResolveReturnInput } from '@/schemas';
import { resolveStockReturn } from '@/services';
import type { WaitingReturn } from '@/types';
import { checkSerialEntry, parseSerialList } from '@/utils';

type ReturnRowProps = {
  row: WaitingReturn;
  /** Only the Admin chooses; Users see the row read-only. */
  canEdit: boolean;
};

type DamageReason = (typeof RETURN_DAMAGE_REASONS)[number];

// One return waiting for receipt, as a table row (T-73, spec m3-inventory Q-STK-5). On a
// phone the row stacks into a card (the table's cells become blocks below the md breakpoint).
// The Admin's three choices sit in the last cell. A serial item asks for the exact serials of
// the returned units first (T-136, Q-TRK-5); Sellable and Damaged need them, Not received does not.
export const ReturnRow = ({ row, canEdit }: ReturnRowProps) => {
  const t = useTranslations('StockReturns');
  const router = useRouter();
  const [isDamagedOpen, setIsDamagedOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<DamageReason>(
    RETURN_DAMAGE_REASONS[0],
  );
  const [note, setNote] = useState('');
  const [serialText, setSerialText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  const serials = useMemo(
    () => parseSerialList(serialText).serials,
    [serialText],
  );
  const serialCheck = checkSerialEntry(serials, row.quantity);
  const isSerialReady = !row.isSerial || serialCheck.ok;

  const save = useCallback(
    async (input: ResolveReturnInput) => {
      setIsSaving(true);
      setHasError(false);
      try {
        await resolveStockReturn(row.id, input);
        router.refresh();
      } catch {
        setHasError(true);
      } finally {
        setIsSaving(false);
      }
    },
    [router, row.id],
  );

  const handleSerialChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) =>
      setSerialText(event.target.value),
    [],
  );
  const handleSellable = useCallback(
    () => save({ choice: 'sellable', serials }),
    [save, serials],
  );
  const handleNotReceived = useCallback(
    () => save({ choice: 'not_received', serials: [] }),
    [save],
  );
  const handleOpenDamaged = useCallback(() => setIsDamagedOpen(true), []);
  const handleCloseDamaged = useCallback(() => setIsDamagedOpen(false), []);
  const handleReasonChange = useCallback(
    (value: string) => setReasonCode(value as DamageReason),
    [],
  );
  const reasonOptions = RETURN_DAMAGE_REASONS.map(code => ({
    value: code,
    label: t(`reasons.${code}`),
  }));
  const handleNoteChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) =>
      setNote(event.target.value),
    [],
  );
  const handleConfirmDamaged = useCallback(
    () =>
      save({
        choice: 'damaged',
        reasonCode,
        note: note.trim() || undefined,
        serials,
      }),
    [save, reasonCode, note, serials],
  );

  const needsNote = reasonCode === 'other';

  return (
    <TableRow className="flex flex-col gap-sm border-border border-b py-md md:table-row md:py-0">
      <TableCell className="block px-md py-sm md:table-cell md:px-lg md:py-md">
        <Text>{row.skuCode}</Text>
      </TableCell>
      <TableCell className="block px-md py-sm md:table-cell md:py-md">
        <Text>{row.platformOrderId}</Text>
      </TableCell>
      <TableCell className="block px-md py-sm tabular-nums md:table-cell md:py-md">
        <Text>{row.quantity}</Text>
      </TableCell>
      <TableCell className="block px-md py-sm md:table-cell md:py-md">
        <Text>{new Date(row.createdAt).toLocaleDateString()}</Text>
        {row.isLongWait && <Text variant="muted">{t('longWait')}</Text>}
      </TableCell>

      {canEdit && (
        <TableCell className="block px-md py-sm md:table-cell md:px-lg md:py-md">
          <div className="flex flex-col gap-sm">
            {row.isSerial && (
              <div className="flex flex-col gap-xs">
                <label className="flex w-full flex-col gap-md text-md md:w-96">
                  {t('serialsLabel')}
                  <Textarea value={serialText} onChange={handleSerialChange} />
                </label>
                <Text variant="muted">
                  {t('serialsEntered', {
                    count: serials.length,
                    max: row.quantity,
                  })}
                </Text>
                {serialText.trim().length > 0 && !serialCheck.ok && (
                  <Text variant="error">
                    {t('serialsInvalid', { max: row.quantity })}
                  </Text>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-sm">
              <Button
                variant="secondary"
                size="sm"
                disabled={isSaving || !isSerialReady}
                onClick={handleSellable}
              >
                {t('sellable')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isSaving || !isSerialReady}
                onClick={handleOpenDamaged}
              >
                {t('damaged')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isSaving}
                onClick={handleNotReceived}
              >
                {t('notReceived')}
              </Button>
            </div>

            {row.isSerial &&
              !isSerialReady &&
              serialText.trim().length === 0 && (
                <Text variant="muted">{t('serialsRequired')}</Text>
              )}

            {isDamagedOpen && (
              <div className="flex flex-col gap-sm">
                <div className="flex flex-col gap-md">
                  <Text>{t('reason')}</Text>
                  <Select
                    aria-label={t('reason')}
                    value={reasonCode}
                    onChange={handleReasonChange}
                    options={reasonOptions}
                    className="w-full sm:w-72"
                  />
                </div>
                {needsNote && (
                  <label className="flex w-full flex-col gap-md text-md sm:w-72">
                    {t('note')}
                    <Textarea value={note} onChange={handleNoteChange} />
                  </label>
                )}
                <div className="flex gap-sm">
                  <Button
                    size="sm"
                    disabled={isSaving}
                    onClick={handleConfirmDamaged}
                  >
                    {t('confirm')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleCloseDamaged}
                  >
                    {t('cancel')}
                  </Button>
                </div>
              </div>
            )}

            {hasError && <Text variant="error">{t('loadError')}</Text>}
          </div>
        </TableCell>
      )}
    </TableRow>
  );
};
