'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Button, Input, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import { bulkOpeningCountInputSchema } from '@/schemas';
import { postBulkOpeningCount } from '@/services';
import type { OpeningStockItem } from '@/types';

type InventoryBulkEntryProps = {
  isOpen: boolean;
  /** The active items whose opening stock was never entered (Q-STK-7). */
  items: readonly OpeningStockItem[];
  onOpenChange: (isOpen: boolean) => void;
  /** Called after the counts are saved, so the overview reloads from the server. */
  onSaved: () => void;
};

// The bulk entry of opening stock (T-74, Q-STK-7): one count field per item never counted.
// An empty field is left out; each filled figure is one count line. The rules are checked
// here before sending and again on the server.
export const InventoryBulkEntry = ({
  isOpen,
  items,
  onOpenChange,
  onSaved,
}: InventoryBulkEntryProps) => {
  const t = useTranslations('InventoryBulkEntry');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = useCallback((skuId: string, value: string) => {
    setCounts(current => ({ ...current, [skuId]: value }));
  }, []);

  const handleSave = useCallback(async () => {
    const lines = items
      .filter(item => (counts[item.skuId] ?? '') !== '')
      .map(item => ({
        skuId: item.skuId,
        quantity: Number(counts[item.skuId]),
      }));
    const parsed = bulkOpeningCountInputSchema.safeParse({ lines });
    if (!parsed.success) {
      setError(t('invalid'));
      return;
    }
    setIsSaving(true);
    try {
      await postBulkOpeningCount(parsed.data);
      setError(null);
      onOpenChange(false);
      onSaved();
    } catch {
      setError(t('saveFailed'));
    } finally {
      setIsSaving(false);
    }
  }, [counts, items, onOpenChange, onSaved, t]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t('close')}
        className="max-h-dvh overflow-y-auto"
      >
        <DialogTitle>{t('title')}</DialogTitle>
        <DialogDescription>{t('hint')}</DialogDescription>
        <ul className="flex flex-col gap-sm">
          {items.map(item => (
            <li
              key={item.skuId}
              className="flex items-center justify-between gap-md"
            >
              <Text>
                {item.name}
                {item.variant ? ` · ${item.variant}` : ''}
              </Text>
              <Input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                aria-label={t('countLabel', { name: item.name })}
                value={counts[item.skuId] ?? ''}
                onChange={event => handleChange(item.skuId, event.target.value)}
                className="w-32"
              />
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-md">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button
            onClick={handleSave}
            isLoading={isSaving}
            loadingLabel={t('saving')}
          >
            {t('save')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
