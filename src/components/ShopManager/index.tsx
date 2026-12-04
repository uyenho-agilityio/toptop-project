'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import { ShopFormDialog } from '@/components/ShopFormDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import { SHOP_PLATFORM_LABELS, type ShopStatus } from '@/constants';
import { updateShop } from '@/services';
import type { ShopView } from '@/types';
import { cn, orderShops } from '@/utils';

type ShopManagerProps = {
  /** The Business's shops when the page loaded, active and inactive. */
  initialShops: ShopView[];
  className?: string;
};

type FormState = { mode: 'add' } | { mode: 'rename'; shop: ShopView };

// The Admin's shop list (T-30): name, platform and status of each shop. Adding
// and renaming open a dialog; the status switch asks for a confirmation that says
// what changes. Shops are never deleted, so there is no delete action.
export const ShopManager = ({ initialShops, className }: ShopManagerProps) => {
  const t = useTranslations('Shops');
  const [shops, setShops] = useState(initialShops);
  const [form, setForm] = useState<FormState | null>(null);
  const [pending, setPending] = useState<ShopView | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSaved = (saved: ShopView) => {
    setShops(current =>
      current.some(item => item.id === saved.id)
        ? current.map(item => (item.id === saved.id ? saved : item))
        : [...current, saved],
    );
    setForm(null);
  };

  const confirmStatus = async () => {
    if (!pending) return;
    const next: ShopStatus =
      pending.status === 'active' ? 'inactive' : 'active';
    setIsFailed(false);
    setIsSaving(true);
    try {
      const updated = await updateShop(pending.id, { status: next });
      setShops(current =>
        current.map(item => (item.id === updated.id ? updated : item)),
      );
      setPending(null);
    } catch {
      setIsFailed(true);
    } finally {
      setIsSaving(false);
    }
  };

  const isDeactivating = pending?.status === 'active';

  return (
    <section
      className={cn(
        'bg-surface border-border shadow-xs flex w-full max-w-3xl flex-col gap-xl rounded-xl border p-xl',
        className,
      )}
    >
      <div className="flex flex-col gap-md sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-sm">
          <Heading level={2}>{t('title')}</Heading>
          <Text variant="muted" size="sm">
            {t('description')}
          </Text>
        </div>
        <Button onClick={() => setForm({ mode: 'add' })}>{t('add')}</Button>
      </div>

      {isFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('saveFailed')}
        </Text>
      )}

      {shops.length === 0 ? (
        <Text variant="muted">{t('empty')}</Text>
      ) : (
        <ul className="flex flex-col gap-md">
          {orderShops(shops).map(shop => {
            const isActive = shop.status === 'active';
            return (
              <li
                key={shop.id}
                className={cn(
                  'border-border flex flex-col gap-md rounded-md border p-md sm:flex-row sm:items-center sm:justify-between',
                  !isActive && 'text-muted-foreground',
                )}
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium" title={shop.name}>
                    {shop.name}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {SHOP_PLATFORM_LABELS[shop.platform]}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-md">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    aria-label={t('statusOf', { name: shop.name })}
                    onClick={() => setPending(shop)}
                    className={cn(
                      'focus-visible:ring-ring inline-flex cursor-pointer items-center gap-sm rounded-full px-md py-xs text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                      isActive
                        ? 'bg-success-soft text-success-text'
                        : 'bg-secondary-soft text-secondary-text',
                    )}
                  >
                    <span aria-hidden>{isActive ? '●' : '○'}</span>
                    {isActive ? t('statusActive') : t('statusInactive')}
                  </button>
                  <Button
                    variant="secondary"
                    fill="outline"
                    size="sm"
                    onClick={() => setForm({ mode: 'rename', shop })}
                  >
                    {t('rename')}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && (
        <ShopFormDialog
          isOpen
          mode={form.mode}
          shop={form.mode === 'rename' ? form.shop : null}
          onSaved={handleSaved}
          onOpenChange={isOpen => {
            if (!isOpen) setForm(null);
          }}
        />
      )}

      <Dialog
        open={pending !== null}
        onOpenChange={isOpen => {
          if (!isOpen) setPending(null);
        }}
      >
        <DialogContent closeLabel={t('close')}>
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">
              {pending &&
                (isDeactivating
                  ? t('deactivateTitle', { name: pending.name })
                  : t('reactivateTitle', { name: pending.name }))}
            </DialogTitle>
            <DialogDescription>
              {isDeactivating ? t('deactivateBody') : t('reactivateBody')}
            </DialogDescription>
          </div>
          <div className="flex justify-end gap-sm">
            <Button
              variant="secondary"
              fill="ghost"
              onClick={() => setPending(null)}
            >
              {t('cancel')}
            </Button>
            <Button
              variant={isDeactivating ? 'error' : 'primary'}
              isLoading={isSaving}
              loadingLabel={t('saving')}
              onClick={confirmStatus}
            >
              {isDeactivating ? t('deactivate') : t('reactivate')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};
