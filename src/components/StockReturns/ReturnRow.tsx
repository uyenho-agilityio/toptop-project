'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Text } from '@/components/commons';
import { RETURN_DAMAGE_REASONS } from '@/constants';
import type { ResolveReturnInput } from '@/schemas';
import { resolveStockReturn } from '@/services';
import type { WaitingReturn } from '@/types';

type ReturnRowProps = {
  row: WaitingReturn;
  /** Only the Admin chooses; Users see the row read-only. */
  canEdit: boolean;
};

type DamageReason = (typeof RETURN_DAMAGE_REASONS)[number];

// One return waiting for receipt, with the Admin's three choices (T-73, spec Q-STK-5).
// The Damaged choice opens a reason from the list; a note is asked only for "Other".
export const ReturnRow = ({ row, canEdit }: ReturnRowProps) => {
  const t = useTranslations('StockReturns');
  const router = useRouter();
  const [isDamagedOpen, setIsDamagedOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<DamageReason>(
    RETURN_DAMAGE_REASONS[0],
  );
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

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

  const handleSellable = useCallback(
    () => save({ choice: 'sellable' }),
    [save],
  );
  const handleNotReceived = useCallback(
    () => save({ choice: 'not_received' }),
    [save],
  );
  const handleOpenDamaged = useCallback(() => setIsDamagedOpen(true), []);
  const handleCloseDamaged = useCallback(() => setIsDamagedOpen(false), []);
  const handleReasonChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) =>
      setReasonCode(event.target.value as DamageReason),
    [],
  );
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
      }),
    [save, reasonCode, note],
  );

  const needsNote = reasonCode === 'other';

  return (
    <li className="flex flex-col gap-sm border-b border-border py-sm">
      <div className="flex flex-wrap justify-between gap-sm">
        <Text>{row.skuCode}</Text>
        <Text>{row.platformOrderId}</Text>
        <Text>{row.quantity}</Text>
        <Text>{new Date(row.createdAt).toLocaleDateString()}</Text>
        {row.isLongWait && <Text>{t('longWait')}</Text>}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-sm">
          <Button
            variant="secondary"
            size="sm"
            disabled={isSaving}
            onClick={handleSellable}
          >
            {t('sellable')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isSaving}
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
      )}

      {canEdit && isDamagedOpen && (
        <div className="flex flex-col gap-sm">
          <label className="flex flex-col gap-xs text-md">
            {t('reason')}
            <select
              value={reasonCode}
              onChange={handleReasonChange}
              className="rounded-md border border-border bg-background px-sm py-xs"
            >
              {RETURN_DAMAGE_REASONS.map(code => (
                <option key={code} value={code}>
                  {t(`reasons.${code}`)}
                </option>
              ))}
            </select>
          </label>
          {needsNote && (
            <label className="flex flex-col gap-xs text-md">
              {t('note')}
              <textarea
                value={note}
                onChange={handleNoteChange}
                className="rounded-md border border-border bg-background px-sm py-xs"
              />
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
            <Button variant="secondary" size="sm" onClick={handleCloseDamaged}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}

      {hasError && <Text>{t('loadError')}</Text>}
    </li>
  );
};
