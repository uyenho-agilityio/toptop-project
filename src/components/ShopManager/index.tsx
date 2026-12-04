'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Heading, Switch, Text } from '@/components/commons';
import { ConnectionChooser } from '@/components/ConnectionChooser';
import { ShopFormDialog } from '@/components/ShopFormDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  buttonVariants,
} from '@/components/ui';
import {
  CONNECTABLE_PLATFORMS,
  SHOP_PLATFORM_LABELS,
  SHOPS_PATH,
  type ConnectionNotice,
  type ShopStatus,
} from '@/constants';
import { useFormat, useToast } from '@/hooks';
import { disconnectShop, updateShop } from '@/services';
import type { ShopView, ToastInput } from '@/types';
import {
  cn,
  connectionActionFor,
  connectionBadgeVariant,
  connectionStartPath,
  orderShops,
} from '@/utils';

type ShopManagerProps = {
  /** The Business's shops when the page loaded, active and inactive. */
  initialShops: ShopView[];
  /** Whether a platform connection can start here (Q-CON-1: off means "not available yet"). */
  isConnectionAvailable?: boolean;
  /** A notice from a returned authorization, shown once as a toast. */
  notice?: { kind: ConnectionNotice; shopId?: string; shopName?: string };
  className?: string;
};

type FormState = { mode: 'add' } | { mode: 'rename'; shop: ShopView };

// Which toast color each notice uses: a success for a connection, an error when
// something was refused or failed, and information otherwise.
const NOTICE_VARIANTS: Record<ConnectionNotice, ToastInput['variant']> = {
  connected: 'success',
  choose: 'info',
  cancelled: 'info',
  failed: 'error',
  different: 'error',
  taken: 'error',
  expired: 'error',
};

// The Admin's shop list (T-30, T-31A): name, platform and status of each shop, and
// the connection of each TikTok Shop. Adding and renaming open a dialog; the status
// switch asks for a confirmation that says what changes. Shops are never deleted.
export const ShopManager = ({
  initialShops,
  isConnectionAvailable = false,
  notice,
  className,
}: ShopManagerProps) => {
  const t = useTranslations('Shops');
  const { formatDate } = useFormat();
  const router = useRouter();
  const { showToast } = useToast();
  const [shops, setShops] = useState(initialShops);
  const [form, setForm] = useState<FormState | null>(null);
  const [pending, setPending] = useState<ShopView | null>(null);
  const [disconnecting, setDisconnecting] = useState<ShopView | null>(null);
  // A returned authorization with several platform shops opens the picker for its shop.
  const [choosing, setChoosing] = useState<ShopView | null>(() =>
    notice?.kind === 'choose'
      ? (initialShops.find(item => item.id === notice.shopId) ?? null)
      : null,
  );
  const [isFailed, setIsFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const noticeKind = notice?.kind ?? null;
  const noticeShopName = notice?.shopName ?? '';

  // Shows the notice once, then clears it from the address so a reload does not repeat it.
  // The ref keeps React's second effect run in development from showing it twice.
  // The picker notice opens the picker instead of a toast (see the state above).
  const hasShownNotice = useRef(false);
  useEffect(() => {
    if (noticeKind === null || hasShownNotice.current) return;
    hasShownNotice.current = true;
    if (noticeKind !== 'choose') {
      showToast({
        message:
          noticeKind === 'connected'
            ? t('notice.connected', { name: noticeShopName })
            : t(`notice.${noticeKind}`),
        variant: NOTICE_VARIANTS[noticeKind],
      });
    }
    window.history.replaceState(null, '', SHOPS_PATH);
  }, [noticeKind, noticeShopName, showToast, t]);

  const handleSaved = (saved: ShopView) => {
    setShops(current =>
      current.some(item => item.id === saved.id)
        ? current.map(item => (item.id === saved.id ? saved : item))
        : [...current, saved],
    );
    setForm(null);
  };

  // A changed shop may change the Business's connection notice, which the layout
  // reads on the server, so the page is refreshed after each change (T-36).
  const replaceShop = (updated: ShopView) => {
    setShops(current =>
      current.map(item => (item.id === updated.id ? updated : item)),
    );
    router.refresh();
  };

  const confirmStatus = async () => {
    if (!pending) return;
    const next: ShopStatus =
      pending.status === 'active' ? 'inactive' : 'active';
    setIsFailed(false);
    setIsSaving(true);
    try {
      replaceShop(await updateShop(pending.id, { status: next }));
      setPending(null);
    } catch {
      setIsFailed(true);
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDisconnect = async () => {
    if (!disconnecting) return;
    setIsFailed(false);
    setIsSaving(true);
    try {
      replaceShop(await disconnectShop(disconnecting.id));
      setDisconnecting(null);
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
            const connection = shop.connection;
            const action = connectionActionFor(connection?.status ?? null);
            const isConnectable =
              isConnectionAvailable &&
              CONNECTABLE_PLATFORMS.includes(shop.platform);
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
                  <Badge
                    variant={connectionBadgeVariant(connection?.status ?? null)}
                    className="w-fit"
                  >
                    {connection
                      ? t(`connectionStatus.${connection.status}`)
                      : t('connectionNotConnected')}
                  </Badge>
                  {connection?.connectedAt && (
                    <Text variant="muted" size="sm">
                      {t('connectedSince', {
                        date: formatDate(connection.connectedAt),
                      })}
                    </Text>
                  )}
                  <Text variant="muted" size="sm">
                    {t('lastSyncUnavailable')}
                  </Text>
                  {connection?.lastError && (
                    <>
                      <Text variant="error" size="sm">
                        {t(`errorCause.${connection.lastError}`)}
                      </Text>
                      {connection.lastErrorAt && (
                        <Text variant="muted" size="sm">
                          {t('errorAt', {
                            date: formatDate(connection.lastErrorAt),
                          })}
                        </Text>
                      )}
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-md">
                  <div className="flex items-center gap-sm">
                    <span className="text-sm">
                      {isActive ? t('statusActive') : t('statusInactive')}
                    </span>
                    <Switch
                      isChecked={isActive}
                      aria-label={t('statusOf', { name: shop.name })}
                      onClick={() => setPending(shop)}
                    />
                  </div>
                  {shop.choices.length > 0 && (
                    <Button
                      variant="secondary"
                      fill="outline"
                      size="sm"
                      onClick={() => setChoosing(shop)}
                    >
                      {t('chooseShop')}
                    </Button>
                  )}
                  {/* Disconnect needs no platform call to start, so it is always
                      offered on a valid connection. Connect and Reconnect need a
                      platform, and show disabled with "not available yet" without one. */}
                  {action === 'disconnect' ? (
                    <Button
                      variant="secondary"
                      fill="outline"
                      size="sm"
                      onClick={() => setDisconnecting(shop)}
                    >
                      {t('disconnect')}
                    </Button>
                  ) : isConnectable ? (
                    <a
                      href={connectionStartPath(shop.id)}
                      className={buttonVariants(
                        action === 'reconnect'
                          ? { size: 'sm' }
                          : {
                              variant: 'secondary',
                              fill: 'outline',
                              size: 'sm',
                            },
                      )}
                    >
                      {t(action === 'reconnect' ? 'reconnect' : 'connect')}
                    </a>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        fill="outline"
                        size="sm"
                        disabled
                      >
                        {t(action === 'reconnect' ? 'reconnect' : 'connect')}
                      </Button>
                      <Text variant="muted" size="sm">
                        {t('connectUnavailable')}
                      </Text>
                    </>
                  )}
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

      {choosing && (
        <ConnectionChooser
          shop={choosing}
          isOpen
          onChosen={replaceShop}
          onOpenChange={isOpen => {
            if (!isOpen) setChoosing(null);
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

      <Dialog
        open={disconnecting !== null}
        onOpenChange={isOpen => {
          if (!isOpen) setDisconnecting(null);
        }}
      >
        <DialogContent closeLabel={t('close')}>
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">
              {disconnecting &&
                t('disconnectTitle', { name: disconnecting.name })}
            </DialogTitle>
            <DialogDescription>{t('disconnectBody')}</DialogDescription>
          </div>
          <div className="flex justify-end gap-sm">
            <Button
              variant="secondary"
              fill="ghost"
              onClick={() => setDisconnecting(null)}
            >
              {t('cancel')}
            </Button>
            <Button
              variant="error"
              isLoading={isSaving}
              loadingLabel={t('saving')}
              onClick={confirmDisconnect}
            >
              {t('disconnect')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};
