'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState, type FormEvent } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { Dialog, DialogContent } from '@/components/ui';
import { changeListingLink, confirmListings } from '@/services';
import type { PlatformListingRow } from '@/types';

type ItemOption = { id: string; code: string; name: string };

type ConfirmProps = {
  isOpen: boolean;
  /** The platform product to confirm (pending) or to change (linked); null when closed. */
  row: PlatformListingRow | null;
  /** Several pending products confirmed together as single items (Q6); empty for one product. */
  bulkRows?: PlatformListingRow[];
  items: readonly ItemOption[];
  onOpenChange: (isOpen: boolean) => void;
  /** Called after a save, so the list can reload from the server. */
  onSaved: () => void;
};

type Action = 'single' | 'combo' | 'link';
type Line = { skuId: string; quantity: string };

const EMPTY_LINE: Line = { skuId: '', quantity: '1' };

// Confirms pending platform products (T-65, Q6): "Single item" with the unit of measure,
// "Combo" with one or more items, or "Link to an existing item" with one item. Several
// pending products are confirmed together only as single items. A linked product shows the
// same item lines to change its link (P-CAT-2).
export const PlatformProductConfirm = ({
  isOpen,
  row,
  bulkRows = [],
  items,
  onOpenChange,
  onSaved,
}: ConfirmProps) => {
  const t = useTranslations('PlatformProductConfirm');
  // A suggested combo (T-156, Q-MAP-6) opens as a combo with its base item and quantity filled
  // in; the Admin can change them, and nothing is saved until the Admin confirms. The parent
  // remounts this dialog for each product, so the start values are read once, on open.
  const suggested =
    bulkRows.length === 0 ? (row?.suggestedCombo ?? null) : null;
  const suggestedBase = suggested
    ? items.find(option => option.code === suggested.code)
    : undefined;
  const [action, setAction] = useState<Action>(suggested ? 'combo' : 'single');
  const [unit, setUnit] = useState('');
  const [lines, setLines] = useState<Line[]>(
    suggested
      ? [
          {
            skuId: suggestedBase?.id ?? '',
            quantity: String(suggested.quantity),
          },
        ]
      : [EMPTY_LINE],
  );
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isBulk = bulkRows.length > 0;
  const targets = isBulk ? bulkRows : row ? [row] : [];
  const isChange = !isBulk && row?.status === 'linked';
  const effectiveAction: Action = isBulk
    ? 'single'
    : isChange
      ? 'combo'
      : action;

  const actionOptions = [
    { value: 'single', label: t('single') },
    { value: 'combo', label: t('combo') },
    { value: 'link', label: t('link') },
  ];
  const itemOptions = items.map(item => ({
    value: item.id,
    label: item.code,
  }));

  const updateLine = useCallback(
    (index: number, patch: Partial<Line>) =>
      setLines(current =>
        current.map((line, position) =>
          position === index ? { ...line, ...patch } : line,
        ),
      ),
    [],
  );

  const addLine = useCallback(
    () => setLines(current => [...current, EMPTY_LINE]),
    [],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (targets.length === 0) return;
    setFailure(null);

    if (effectiveAction === 'single' && unit.trim() === '') {
      setFailure(t('needUnit'));
      return;
    }
    const components =
      effectiveAction === 'single'
        ? []
        : lines.map(line => ({
            skuId: line.skuId,
            quantity: Number(line.quantity),
          }));
    if (
      effectiveAction !== 'single' &&
      components.some(
        component =>
          component.skuId === '' ||
          !Number.isInteger(component.quantity) ||
          component.quantity < 1,
      )
    ) {
      setFailure(t('needItem'));
      return;
    }

    setIsSaving(true);
    try {
      if (isChange && row) await changeListingLink(row.id, components);
      else
        await confirmListings(
          effectiveAction === 'single'
            ? {
                action: 'single',
                listingIds: targets.map(target => target.id),
                components: [],
                unit: unit.trim(),
              }
            : {
                action: effectiveAction,
                listingIds: targets.map(target => target.id),
                components,
              },
        );
      onSaved();
    } catch {
      setFailure(t('failed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t('close')}
        className="max-h-dvh overflow-y-auto"
      >
        {isOpen && targets.length > 0 && (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col gap-lg"
          >
            <Text className="font-semibold">
              {isBulk
                ? t('bulkTitle', { n: targets.length })
                : isChange
                  ? t('changeTitle')
                  : t('title')}
            </Text>
            <Text size="sm">
              {targets.map(target => target.name).join(', ')}
            </Text>

            {!isChange && !isBulk && (
              <Select
                aria-label={t('action')}
                value={action}
                onChange={value => setAction(value as Action)}
                options={actionOptions}
              />
            )}

            {effectiveAction === 'single' && (
              <Input
                aria-label={t('unit')}
                value={unit}
                onChange={event => setUnit(event.target.value)}
              />
            )}

            {effectiveAction !== 'single' &&
              lines.map((line, index) => (
                <div key={index} className="flex gap-sm">
                  <Select
                    aria-label={t('item', { n: index + 1 })}
                    value={line.skuId}
                    onChange={value => updateLine(index, { skuId: value })}
                    options={itemOptions}
                    className="flex-1"
                  />
                  <Input
                    type="number"
                    min={1}
                    aria-label={t('quantity', { n: index + 1 })}
                    value={line.quantity}
                    onChange={event =>
                      updateLine(index, { quantity: event.target.value })
                    }
                    className="w-24"
                  />
                </div>
              ))}

            {effectiveAction === 'combo' && (
              <Button variant="secondary" fill="ghost" onClick={addLine}>
                {t('addItem')}
              </Button>
            )}

            {failure && (
              <Text variant="error" size="sm" role="alert">
                {failure}
              </Text>
            )}

            <div className="flex justify-end gap-sm">
              <Button
                variant="secondary"
                fill="ghost"
                onClick={() => onOpenChange(false)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isChange ? t('save') : t('confirm')}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
