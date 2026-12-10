'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { LotSplitDialog } from '@/components/LotSplitDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import {
  MAX_OPTION_COUNT,
  TRACKING_MODES,
  type TrackingMode,
} from '@/constants';

// The configuration of an inventory item (T-66): the tracking mode, the variant names
// and values, the lead time, safety stock and manual reorder level. It opens from the
// item form as its own dialog so the item form stays short. The typed values stay in
// the item form's state; this dialog only edits them.

export type AttributeText = {
  trackingMode: TrackingMode;
  names: string[];
  values: string[];
  purchaseName: string;
  purchaseFactor: string;
  leadTime: string;
  safetyStock: string;
  reorderLevel: string;
};

type AttributesDialogProps = {
  isOpen: boolean;
  attributes: AttributeText;
  onChange: (change: Partial<AttributeText>) => void;
  onOpenChange: (isOpen: boolean) => void;
  /** The item and its stock on hand; null for an item not saved yet (T-67). */
  skuId: string | null;
  stockOnHand: number | null;
};

export const AttributesDialog = ({
  isOpen,
  attributes,
  onChange,
  onOpenChange,
  skuId,
  stockOnHand,
}: AttributesDialogProps) => {
  const t = useTranslations('Inventory');
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const trackingId = useId();
  const variantNameId = useId();
  const variantValueId = useId();
  const leadTimeId = useId();
  const safetyId = useId();
  const reorderId = useId();
  const updateAttributes = onChange;

  const trackingOptions = TRACKING_MODES.map(value => ({
    value,
    label: t(`dialog.tracking.${value}`),
  }));
  const slots = Array.from({ length: MAX_OPTION_COUNT }, (_, index) => index);
  const hasStock = (stockOnHand ?? 0) > 0;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t('dialog.close')}
        className="max-h-dvh overflow-y-auto"
      >
        <div className="flex flex-col gap-xl">
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">
              {t('dialog.configTitle')}
            </DialogTitle>
            <DialogDescription>{t('dialog.configIntro')}</DialogDescription>
          </div>

          <div className="flex flex-col gap-sm">
            <label htmlFor={trackingId} className="text-md font-medium">
              {t('dialog.trackingMode')}
            </label>
            <Select
              id={trackingId}
              aria-label={t('dialog.trackingMode')}
              value={attributes.trackingMode}
              onChange={value =>
                updateAttributes({ trackingMode: value as TrackingMode })
              }
              options={trackingOptions}
              className="w-full"
            />
            <Text as="span" size="xs" variant="muted">
              {t('dialog.trackingModeHint')}
            </Text>
            {hasStock && attributes.trackingMode === 'serial' && (
              <Text variant="error" size="sm">
                {t('dialog.serialBlocked')}
              </Text>
            )}
            {hasStock && attributes.trackingMode === 'lot' && skuId && (
              <Button
                variant="secondary"
                fill="outline"
                onClick={() => setIsSplitOpen(true)}
              >
                {t('dialog.splitStock')}
              </Button>
            )}
            {skuId && stockOnHand !== null && (
              <LotSplitDialog
                isOpen={isSplitOpen}
                skuId={skuId}
                stockOnHand={stockOnHand}
                onOpenChange={setIsSplitOpen}
                onSaved={() => setIsSplitOpen(false)}
              />
            )}
          </div>

          {slots.map(index => (
            <div
              key={index}
              className="grid gap-sm md:grid-cols-2 md:grid-rows-[auto_auto_auto]"
            >
              <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
                <label
                  htmlFor={`${variantNameId}-${index}`}
                  className="text-md font-medium"
                >
                  {t('dialog.variantName', { index: index + 1 })}
                </label>
                <Input
                  id={`${variantNameId}-${index}`}
                  value={attributes.names[index]}
                  onChange={event => {
                    const names = [...attributes.names];
                    names[index] = event.target.value;
                    updateAttributes({ names });
                  }}
                />
                <Text as="span" size="xs" variant="muted">
                  {t('dialog.variantNameHint')}
                </Text>
              </div>
              <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
                <label
                  htmlFor={`${variantValueId}-${index}`}
                  className="text-md font-medium"
                >
                  {t('dialog.variantValue', { index: index + 1 })}
                </label>
                <Input
                  id={`${variantValueId}-${index}`}
                  value={attributes.values[index]}
                  onChange={event => {
                    const values = [...attributes.values];
                    values[index] = event.target.value;
                    updateAttributes({ values });
                  }}
                />
                <Text as="span" size="xs" variant="muted">
                  {t('dialog.variantValueHint')}
                </Text>
              </div>
            </div>
          ))}

          <div className="grid gap-sm md:grid-cols-3 md:grid-rows-[auto_auto_auto]">
            <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
              <label htmlFor={leadTimeId} className="text-md font-medium">
                {t('dialog.leadTime')}
              </label>
              <Input
                id={leadTimeId}
                inputMode="numeric"
                value={attributes.leadTime}
                onChange={event =>
                  updateAttributes({ leadTime: event.target.value })
                }
              />
              <Text as="span" size="xs" variant="muted">
                {t('dialog.leadTimeHint')}
              </Text>
            </div>
            <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
              <label htmlFor={safetyId} className="text-md font-medium">
                {t('dialog.safetyStock')}
              </label>
              <Input
                id={safetyId}
                inputMode="numeric"
                value={attributes.safetyStock}
                onChange={event =>
                  updateAttributes({ safetyStock: event.target.value })
                }
              />
              <Text as="span" size="xs" variant="muted">
                {t('dialog.safetyStockHint')}
              </Text>
            </div>
            <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
              <label htmlFor={reorderId} className="text-md font-medium">
                {t('dialog.reorderLevel')}
              </label>
              <Input
                id={reorderId}
                inputMode="numeric"
                value={attributes.reorderLevel}
                onChange={event =>
                  updateAttributes({ reorderLevel: event.target.value })
                }
              />
              <Text as="span" size="xs" variant="muted">
                {t('dialog.reorderLevelHint')}
              </Text>
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={() => onOpenChange(false)}>
              {t('dialog.done')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
