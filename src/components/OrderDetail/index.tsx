import { useLocale, useTranslations } from 'next-intl';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui';
import type { OrderSource } from '@/constants';
import type { Locale, OrderDetail, OrderStatus } from '@/types';
import { formatDateTime, formatMoney } from '@/utils';

type OrderDetailPanelProps = {
  /** The order to show; null while it is loading. */
  detail: OrderDetail | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

// Only a cancelled or returned order has a cancel or return reason (T-55).
const ENDED_STATUSES: readonly OrderStatus[] = ['cancelled', 'returned'];

// The side panel of one order (T-55, spec m4-sales.md, Q-SAL-10). Read only: editing a
// hand-entered order stays in the order list's dialog (T-54).
export const OrderDetailPanel = ({
  detail,
  isOpen,
  onOpenChange,
}: OrderDetailPanelProps) => {
  const t = useTranslations('OrderDetail');
  const tList = useTranslations('OrderList');
  const locale = useLocale() as Locale;

  const sourceLabel = (source: OrderSource | null) =>
    source ? t(`sourceText.${source}`) : t('sourceText.unknown');

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" closeLabel={t('close')}>
        <SheetTitle>{t('title')}</SheetTitle>
        <SheetDescription className="sr-only">{t('title')}</SheetDescription>
        {detail && (
          <div className="flex flex-col gap-4 p-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt>{t('orderId')}</dt>
              <dd>{detail.platformOrderId}</dd>
              <dt>{t('shop')}</dt>
              <dd>{detail.shopName}</dd>
              <dt>{t('orderTime')}</dt>
              <dd>{formatDateTime(detail.orderTime, locale)}</dd>
              <dt>{t('status')}</dt>
              <dd>{tList(`statusText.${detail.status}`)}</dd>
              <dt>{t('outcome')}</dt>
              <dd>{tList(`outcomeText.${detail.outcome}`)}</dd>
              <dt>{t('source')}</dt>
              <dd>{sourceLabel(detail.source)}</dd>
              {detail.paymentMethod && (
                <>
                  <dt>{t('payment')}</dt>
                  <dd>{t(`paymentText.${detail.paymentMethod}`)}</dd>
                </>
              )}
              {detail.recipientProvince && (
                <>
                  <dt>{t('province')}</dt>
                  <dd>{detail.recipientProvince}</dd>
                </>
              )}
              {detail.substatus && (
                <>
                  <dt>{t('substatus')}</dt>
                  <dd>{detail.substatus}</dd>
                </>
              )}
            </dl>

            {ENDED_STATUSES.includes(detail.status) && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {detail.cancelReturnType && (
                  <>
                    <dt>{t('cancelReturnType')}</dt>
                    <dd>{detail.cancelReturnType}</dd>
                  </>
                )}
                {detail.cancelledBy && (
                  <>
                    <dt>{t('cancelledBy')}</dt>
                    <dd>{detail.cancelledBy}</dd>
                  </>
                )}
                {detail.cancelReason && (
                  <>
                    <dt>{t('cancelReason')}</dt>
                    <dd>{detail.cancelReason}</dd>
                  </>
                )}
              </dl>
            )}

            <div className="text-sm">
              <p className="font-medium">{t('lines')}</p>
              <ul className="flex flex-col gap-2">
                {detail.lines.map(line => (
                  <li key={line.sku}>
                    <p>{line.productName ?? line.sku}</p>
                    <p>
                      {t('lineSku')}: {line.sku} · {t('lineQuantity')}:{' '}
                      {line.quantity} · {t('linePrice')}:{' '}
                      {formatMoney(line.price, locale)} · {t('lineDiscount')}:{' '}
                      {formatMoney(line.discount, locale)} · {t('lineValue')}:{' '}
                      {formatMoney(line.value, locale)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
