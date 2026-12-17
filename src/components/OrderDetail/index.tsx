import { useLocale, useTranslations } from 'next-intl';
import { Badge, Card, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import type { OrderSource } from '@/constants';
import type { Locale, OrderDetail, OrderStatus, Variant } from '@/types';
import { formatDateTime, formatMoney } from '@/utils';
import { DetailRow } from './DetailRow';

type OrderDetailPanelProps = {
  /** The order to show; null while it is loading. */
  detail: OrderDetail | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

// Only a cancelled or returned order has a cancel or return reason (T-55).
const ENDED_STATUSES: readonly OrderStatus[] = ['cancelled', 'returned'];

// The colour of each status: good, bad, or neutral (docs/design/ui-ux.md).
const STATUS_VARIANT: Record<OrderStatus, Variant> = {
  to_ship: 'secondary',
  shipping: 'secondary',
  completed: 'success',
  cancelled: 'error',
  returned: 'error',
};

// The order detail (T-55, spec m4-sales.md, Q-SAL-10): a dialog with the order, its cancel
// or return reason and its products. Read only; editing a hand-entered order stays in the
// order list's dialog (T-54).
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
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('close')} className="max-w-lg">
        <div className="flex flex-col gap-lg">
          <div className="flex flex-col gap-sm">
            <DialogTitle className="font-bold break-all">
              {detail?.platformOrderId ?? t('title')}
            </DialogTitle>
            <DialogDescription asChild>
              <Text size="sm" variant="muted">
                {detail
                  ? `${detail.shopName} · ${formatDateTime(detail.orderTime, locale)}`
                  : t('title')}
              </Text>
            </DialogDescription>
            {detail && (
              <div className="flex flex-wrap gap-xs">
                <Badge variant={STATUS_VARIANT[detail.status]}>
                  {tList(`statusText.${detail.status}`)}
                </Badge>
                {detail.outcome !== 'valid' && (
                  <Badge variant="error">
                    {tList(`outcomeText.${detail.outcome}`)}
                  </Badge>
                )}
                <Badge>{sourceLabel(detail.source)}</Badge>
              </div>
            )}
          </div>

          {detail && (
            <>
              <Card size="sm" className="flex flex-col gap-sm">
                <Text size="sm" className="font-semibold">
                  {t('infoTitle')}
                </Text>
                <dl className="flex flex-col gap-sm">
                  <DetailRow
                    label={t('substatus')}
                    value={detail.substatus}
                    missingText={t('noValue')}
                  />
                  <DetailRow
                    label={t('province')}
                    value={detail.recipientProvince}
                    missingText={t('noValue')}
                  />
                  <DetailRow
                    label={t('channel')}
                    value={t(`channelText.${detail.channel ?? 'unknown'}`)}
                    missingText={t('noValue')}
                  />
                  <DetailRow
                    label={t('payment')}
                    value={
                      detail.paymentMethod
                        ? t(`paymentText.${detail.paymentMethod}`)
                        : null
                    }
                    missingText={t('noValue')}
                  />
                </dl>
              </Card>

              {ENDED_STATUSES.includes(detail.status) && (
                <Card size="sm" className="flex flex-col gap-sm">
                  <Text size="sm" className="font-semibold">
                    {t('endedTitle')}
                  </Text>
                  <dl className="flex flex-col gap-sm">
                    <DetailRow
                      label={t('cancelReturnType')}
                      value={detail.cancelReturnType}
                      missingText={t('noValue')}
                    />
                    <DetailRow
                      label={t('cancelledBy')}
                      value={detail.cancelledBy}
                      missingText={t('noValue')}
                    />
                    <DetailRow
                      label={t('cancelReason')}
                      value={detail.cancelReason}
                      missingText={t('noValue')}
                    />
                  </dl>
                </Card>
              )}

              <Card size="sm" className="flex flex-col gap-sm">
                <Text size="sm" className="font-semibold">
                  {t('lines')}
                </Text>
                <ul className="flex flex-col divide-y divide-border">
                  {detail.lines.map(line => (
                    <li
                      key={line.sku}
                      className="flex items-start justify-between gap-md py-sm"
                    >
                      <div className="flex min-w-0 flex-col">
                        <Text size="sm" className="font-medium break-words">
                          {line.productName ?? line.sku}
                        </Text>
                        <Text size="xs" variant="muted">
                          {t('lineSku')}: {line.sku} · {t('lineQuantity')}:{' '}
                          {line.quantity}
                        </Text>
                        <Text
                          size="xs"
                          variant="muted"
                          className="tabular-nums"
                        >
                          {formatMoney(line.price, locale)} −{' '}
                          {t('lineDiscount')}{' '}
                          {formatMoney(line.discount, locale)}
                        </Text>
                      </div>
                      <Text size="sm" className="font-semibold tabular-nums">
                        {formatMoney(line.value, locale)}
                      </Text>
                    </li>
                  ))}
                </ul>
                <div className="flex items-baseline justify-between gap-md border-t border-border pt-sm">
                  <Text size="sm" variant="muted">
                    {t('total')}
                  </Text>
                  <Text className="font-bold tabular-nums">
                    {formatMoney(
                      detail.lines.reduce((sum, line) => sum + line.value, 0),
                      locale,
                    )}
                  </Text>
                </div>
              </Card>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
