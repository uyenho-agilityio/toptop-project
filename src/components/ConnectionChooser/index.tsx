'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState, type ChangeEvent } from 'react';
import { Button, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import { chooseConnectionShop } from '@/services';
import type { ShopView } from '@/types';

type ConnectionChooserProps = {
  /** The shop whose authorization returned several platform shops. */
  shop: ShopView;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called with the shop after the Admin's pick is saved. */
  onChosen: (view: ShopView) => void;
};

// The short list of platform shops after an authorization that returned several
// (Q-CON-5). The Admin picks one; the others are not connected.
export const ConnectionChooser = ({
  shop,
  isOpen,
  onOpenChange,
  onChosen,
}: ConnectionChooserProps) => {
  const t = useTranslations('Shops');
  const [selected, setSelected] = useState<string | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setSelected(event.target.value),
    [],
  );

  const handleCancel = useCallback(() => onOpenChange(false), [onOpenChange]);

  const handleConfirm = useCallback(async () => {
    if (selected === null) return;
    setIsFailed(false);
    setIsSaving(true);
    try {
      const saved = await chooseConnectionShop(shop.id, selected);
      onChosen(saved);
      onOpenChange(false);
    } catch {
      setIsFailed(true);
    } finally {
      setIsSaving(false);
    }
  }, [onChosen, onOpenChange, selected, shop.id]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('close')}>
        <div className="flex flex-col gap-sm">
          <DialogTitle className="text-lg">{t('chooserTitle')}</DialogTitle>
          <DialogDescription>
            {t('chooserBody', { name: shop.name })}
          </DialogDescription>
        </div>
        <fieldset className="flex flex-col gap-sm">
          <legend className="sr-only">{t('chooserTitle')}</legend>
          {shop.choices.map(choice => (
            <label
              key={choice.externalShopId}
              className="border-border flex items-center gap-sm rounded-md border p-md"
            >
              <input
                type="radio"
                name="platform-shop"
                value={choice.externalShopId}
                checked={selected === choice.externalShopId}
                onChange={handleChange}
              />
              <span>{choice.externalShopName}</span>
            </label>
          ))}
        </fieldset>
        {isFailed && (
          <Text variant="error" size="sm" role="alert">
            {t('connectFailed')}
          </Text>
        )}
        <div className="flex justify-end gap-sm">
          <Button variant="secondary" fill="ghost" onClick={handleCancel}>
            {t('cancel')}
          </Button>
          <Button
            disabled={selected === null}
            isLoading={isSaving}
            loadingLabel={t('saving')}
            onClick={handleConfirm}
          >
            {t('chooserConfirm')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
