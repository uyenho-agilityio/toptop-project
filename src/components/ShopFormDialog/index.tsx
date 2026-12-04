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
import {
  SHOP_PLATFORM_LABELS,
  SHOP_PLATFORMS,
  type ShopPlatformCode,
} from '@/constants';
import { shopNameSchema } from '@/schemas';
import { createShop, HttpError, updateShop } from '@/services';
import type { ShopView } from '@/types';

type ShopFormDialogProps = {
  isOpen: boolean;
  /** `add` for a new shop; `rename` keeps the platform, which cannot change. */
  mode: 'add' | 'rename';
  /** The shop to rename; null when adding. */
  shop: ShopView | null;
  /** Called with the saved shop, so the list can show it. */
  onSaved: (shop: ShopView) => void;
  onOpenChange: (isOpen: boolean) => void;
};

type FormFailure = 'invalid' | 'taken' | 'failed';

// Adds a shop (name and platform) or renames one (name only). The name is
// checked here for length; the server checks that it is unique (Q-SHOP-3).
export const ShopFormDialog = ({
  isOpen,
  mode,
  shop,
  onSaved,
  onOpenChange,
}: ShopFormDialogProps) => {
  const t = useTranslations('Shops');
  const nameId = useId();
  const hintId = useId();
  const platformLabelId = useId();
  const [name, setName] = useState(shop?.name ?? '');
  const [platform, setPlatform] = useState<ShopPlatformCode>('tiktok_shop');
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = shopNameSchema.safeParse(name);
    if (!parsed.success) {
      setFailure('invalid');
      return;
    }

    setFailure(null);
    setIsSaving(true);
    try {
      const saved =
        mode === 'rename' && shop
          ? await updateShop(shop.id, { name: parsed.data })
          : await createShop({ name: parsed.data, platform });
      onSaved(saved);
    } catch (error) {
      setFailure(
        error instanceof HttpError && error.status === 409 ? 'taken' : 'failed',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const failureMessage: Record<FormFailure, string> = {
    invalid: t('nameInvalid'),
    taken: t('nameTaken'),
    failed: t('saveFailed'),
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('close')}>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-xl"
        >
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">
              {mode === 'rename' ? t('dialogRenameTitle') : t('dialogAddTitle')}
            </DialogTitle>
            {mode === 'rename' && (
              <DialogDescription>{t('platformFixed')}</DialogDescription>
            )}
          </div>

          <div className="flex flex-col gap-sm">
            <label htmlFor={nameId} className="text-md font-medium">
              {t('nameLabel')}
            </label>
            <Input
              id={nameId}
              value={name}
              autoFocus
              aria-invalid={failure === 'invalid' || undefined}
              aria-describedby={hintId}
              onChange={event => setName(event.target.value)}
            />
            <Text as="span" size="xs" variant="muted" id={hintId}>
              {t('nameHint')}
            </Text>
          </div>

          {mode === 'add' ? (
            <div
              role="group"
              aria-labelledby={platformLabelId}
              className="flex flex-col gap-sm"
            >
              <span id={platformLabelId} className="text-md font-medium">
                {t('platformLabel')}
              </span>
              <div className="flex flex-wrap gap-sm">
                {SHOP_PLATFORMS.map(code => {
                  const isSelected = platform === code;
                  return (
                    <Button
                      key={code}
                      variant="primary"
                      fill={isSelected ? 'solid' : 'outline'}
                      size="sm"
                      aria-pressed={isSelected}
                      onClick={() => setPlatform(code)}
                    >
                      {SHOP_PLATFORM_LABELS[code]}
                    </Button>
                  );
                })}
              </div>
            </div>
          ) : (
            <Text variant="muted" size="sm">
              {t('platformLabel')}:{' '}
              {shop ? SHOP_PLATFORM_LABELS[shop.platform] : ''}
            </Text>
          )}

          {failure && (
            <Text variant="error" size="sm" role="alert">
              {failureMessage[failure]}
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
            <Button
              type="submit"
              isLoading={isSaving}
              loadingLabel={t('saving')}
            >
              {mode === 'rename' ? t('save') : t('addSubmit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
