'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import type { LotInput } from '@/schemas';
import { HttpError, splitStockIntoLots } from '@/services';

type LotSplitDialogProps = {
  isOpen: boolean;
  skuId: string;
  /** The stock on hand the lots must add up to (Q-TRK-4). */
  stockOnHand: number;
  onOpenChange: (isOpen: boolean) => void;
  /** Called after the lots are saved, so the item reloads from the server. */
  onSaved: () => void;
};

type LotRow = {
  lotCode: string;
  expiresOn: string;
  manufacturedOn: string;
  quantity: string;
};

const emptyRow = (): LotRow => ({
  lotCode: '',
  expiresOn: '',
  manufacturedOn: '',
  quantity: '',
});

// The lots as the server takes them. A blank code and a blank manufacturing date are
// left out, so the server generates the code.
const lotsFrom = (rows: LotRow[]): LotInput[] =>
  rows.map(row => ({
    ...(row.lotCode.trim() && { lotCode: row.lotCode.trim() }),
    expiresOn: row.expiresOn,
    ...(row.manufacturedOn && { manufacturedOn: row.manufacturedOn }),
    quantity: Number(row.quantity),
  }));

// Splits the stock on hand of one item into lots (T-67, spec m3-inventory Q-TRK-4). Save
// stays disabled until the lots add up to the stock on hand and each lot has an expiry.
export const LotSplitDialog = ({
  isOpen,
  skuId,
  stockOnHand,
  onOpenChange,
  onSaved,
}: LotSplitDialogProps) => {
  const t = useTranslations('LotSplit');
  const ids = useId();

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('close')}>
        {isOpen && (
          <LotSplitForm
            ids={ids}
            skuId={skuId}
            stockOnHand={stockOnHand}
            onCancel={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

type LotSplitFormProps = {
  ids: string;
  skuId: string;
  stockOnHand: number;
  onCancel: () => void;
  onSaved: () => void;
};

const LotSplitForm = ({
  ids,
  skuId,
  stockOnHand,
  onCancel,
  onSaved,
}: LotSplitFormProps) => {
  const t = useTranslations('LotSplit');
  const [rows, setRows] = useState<LotRow[]>([emptyRow()]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const total = rows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  const isBalanced = total === stockOnHand;
  const hasExpiry = rows.every(row => row.expiresOn !== '');
  const canSave = isBalanced && hasExpiry && !isSaving;

  const updateRow = (index: number, change: Partial<LotRow>) =>
    setRows(current =>
      current.map((row, position) =>
        position === index ? { ...row, ...change } : row,
      ),
    );

  const removeRow = (index: number) =>
    setRows(current => current.filter((_row, position) => position !== index));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await splitStockIntoLots(skuId, lotsFrom(rows));
      onSaved();
    } catch (error) {
      setSaveError(
        error instanceof HttpError ? error.message : t('errors.save'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
      <DialogTitle>{t('title')}</DialogTitle>
      <DialogDescription>{t('description')}</DialogDescription>
      <Text size="sm">{t('stockOnHand', { count: stockOnHand })}</Text>

      {rows.map((row, index) => (
        <fieldset key={index} className="flex flex-col gap-sm">
          <label
            htmlFor={`${ids}-${index}-code`}
            className="text-sm font-medium"
          >
            {t('lotCode')}
          </label>
          <Input
            id={`${ids}-${index}-code`}
            value={row.lotCode}
            onChange={event =>
              updateRow(index, { lotCode: event.target.value })
            }
          />
          <label
            htmlFor={`${ids}-${index}-expiry`}
            className="text-sm font-medium"
          >
            {t('expiresOn')}
          </label>
          <Input
            id={`${ids}-${index}-expiry`}
            type="date"
            value={row.expiresOn}
            onChange={event =>
              updateRow(index, { expiresOn: event.target.value })
            }
          />
          <label
            htmlFor={`${ids}-${index}-manufactured`}
            className="text-sm font-medium"
          >
            {t('manufacturedOn')}
          </label>
          <Input
            id={`${ids}-${index}-manufactured`}
            type="date"
            value={row.manufacturedOn}
            onChange={event =>
              updateRow(index, { manufacturedOn: event.target.value })
            }
          />
          <label
            htmlFor={`${ids}-${index}-quantity`}
            className="text-sm font-medium"
          >
            {t('quantity')}
          </label>
          <Input
            id={`${ids}-${index}-quantity`}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={row.quantity}
            onChange={event =>
              updateRow(index, { quantity: event.target.value })
            }
          />
          {rows.length > 1 && (
            <Button
              variant="secondary"
              fill="outline"
              size="sm"
              onClick={() => removeRow(index)}
            >
              {t('removeLot')}
            </Button>
          )}
        </fieldset>
      ))}

      <Button
        variant="secondary"
        fill="outline"
        onClick={() => setRows(current => [...current, emptyRow()])}
      >
        {t('addLot')}
      </Button>

      <Text size="sm" variant={isBalanced ? 'muted' : 'error'}>
        {t('total', { total, stockOnHand })}
      </Text>
      {saveError && (
        <Text variant="error" size="sm">
          {saveError}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          disabled={!canSave}
          isLoading={isSaving}
          loadingLabel={t('saving')}
        >
          {t('save')}
        </Button>
      </div>
    </form>
  );
};
