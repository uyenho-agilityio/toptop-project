'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import { PurchasePaymentForm } from '@/components/PurchasePaymentDialog';
import { ReceiveRecordForm } from '@/components/ReceiveRecordDialog';
import { Dialog, DialogContent } from '@/components/ui';
import { cancelPurchaseRecord } from '@/services';
import type {
  PurchaseItemOption,
  PurchaseRecordListPage,
  PurchasePaymentView,
  PurchaseRecordView,
  SupplierView,
} from '@/types';
import { formatDate, formatMoney } from '@/utils';
import { PurchaseRecordForm } from './PurchaseRecordForm';

type PurchaseRecordsProps = {
  /** The purchase records and the main supplier of each item, loaded on the server. */
  page: PurchaseRecordListPage;
  /** The active suppliers the form can choose. */
  suppliers: SupplierView[];
  /** The active items the form can choose. Empty when the User cannot add purchases. */
  items: PurchaseItemOption[];
  /** True for the Admin, who adds, edits and cancels; a User only views. */
  canEdit: boolean;
};

type DialogState = { isOpen: boolean; record: PurchaseRecordView | null };

// The payment dialog: a new payment on a record (payment null), or the cancel of one
// payment (T-78).
type PaymentDialogState = {
  record: PurchaseRecordView;
  payment: PurchasePaymentView | null;
} | null;

// The Purchase records section of the Suppliers tab (T-77). It lists each record with its
// supplier, dates, deposit and total. The Admin adds a purchase, and edits or cancels one
// that is still waiting for delivery. Saves reload the page from the server.
export const PurchaseRecords = ({
  page,
  suppliers,
  items,
  canEdit,
}: PurchaseRecordsProps) => {
  const t = useTranslations('PurchaseRecords');
  const locale = useLocale() as 'en' | 'vi';
  // A record still owed shows its payment status in the error colour, a paid one in the success colour.
  const paymentVariantOf = (
    paymentStatus: PurchaseRecordView['paymentStatus'],
  ) => (paymentStatus === 'paid_in_full' ? 'success' : 'error');

  // The label of a record's status: waiting, received or cancelled (T-79).
  const statusLabelOf = (status: PurchaseRecordView['status']) => {
    switch (status) {
      case 'waiting':
        return t('status.waiting');
      case 'received':
        return t('status.received');
      default:
        return t('status.cancelled');
    }
  };
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>({
    isOpen: false,
    record: null,
  });
  const [isCancelFailed, setIsCancelFailed] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<PaymentDialogState>(null);
  // The waiting record whose delivery is being confirmed (T-79); null when closed.
  const [receivingRecord, setReceivingRecord] =
    useState<PurchaseRecordView | null>(null);
  // The answers of saved payments, kept with the page they came from: a page loaded again
  // from the server has its own records, so the saved answers no longer apply to it.
  const [saved, setSaved] = useState<{
    page: PurchaseRecordListPage;
    views: Record<string, PurchaseRecordView>;
  } | null>(null);
  const savedViews = saved?.page === page ? saved.views : {};
  const records = page.records.map(stored => savedViews[stored.id] ?? stored);

  const handlePaymentDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setPaymentDialog(null);
  }, []);
  // A saved payment shows at once: the server's answer replaces the record in the list
  // until the page is loaded again, so the card never shows the amount from before.
  const handlePaymentSaved = useCallback(
    (updated: PurchaseRecordView) => {
      setSaved(current => ({
        page,
        views: {
          ...(current?.page === page ? current.views : {}),
          [updated.id]: updated,
        },
      }));
      setPaymentDialog(null);
      router.refresh();
    },
    [page, router],
  );
  const handlePaymentDialogCancel = useCallback(
    () => setPaymentDialog(null),
    [],
  );
  const handleReceiveDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setReceivingRecord(null);
  }, []);
  // A confirmed delivery reloads the page: the record now shows as received.
  const handleReceiveSaved = useCallback(() => {
    setReceivingRecord(null);
    router.refresh();
  }, [router]);
  const handleReceiveCancel = useCallback(() => setReceivingRecord(null), []);

  const handleAddClick = useCallback(
    () => setDialog({ isOpen: true, record: null }),
    [],
  );
  const handleEditRecord = useCallback(
    (record: PurchaseRecordView) => setDialog({ isOpen: true, record }),
    [],
  );
  const handleDialogOpenChange = useCallback(
    (isOpen: boolean) => setDialog(current => ({ ...current, isOpen })),
    [],
  );
  const handleSaved = useCallback(() => {
    setDialog({ isOpen: false, record: null });
    router.refresh();
  }, [router]);
  const handleCancelRecord = async (record: PurchaseRecordView) => {
    setIsCancelFailed(false);
    try {
      await cancelPurchaseRecord(record.id);
      router.refresh();
    } catch {
      setIsCancelFailed(true);
    }
  };

  return (
    <section className="flex flex-col gap-xl">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="flex flex-col gap-sm">
          <Heading level={2}>{t('title')}</Heading>
          <Text size="sm" variant="muted">
            {t('description')}
          </Text>
        </div>
        {canEdit && <Button onClick={handleAddClick}>{t('add')}</Button>}
      </div>

      {isCancelFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('cancelFailed')}
        </Text>
      )}

      {page.records.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text variant="muted">{t('empty')}</Text>
        </Card>
      ) : (
        <ul className="flex flex-col gap-md">
          {records.map(record => (
            <li key={record.id}>
              <Card className="flex flex-col gap-md p-lg">
                <div className="flex flex-wrap items-start justify-between gap-md">
                  <div className="flex flex-col gap-xs">
                    <Text className="font-medium">{record.number}</Text>
                    <Text size="sm" variant="muted">
                      {record.supplierName} ·{' '}
                      {formatDate(record.orderDate, locale)}
                    </Text>
                    <Text size="sm" variant="muted">
                      {record.dueDate
                        ? formatDate(record.dueDate, locale)
                        : t('notEntered')}
                    </Text>
                  </div>
                  <div className="flex flex-col items-end gap-xs">
                    <Text className="text-primary text-lg font-semibold">
                      {formatMoney(record.total, locale)}
                    </Text>
                    <Text size="sm" variant="muted">
                      {statusLabelOf(record.status)}
                    </Text>
                    <Text
                      size="sm"
                      variant={paymentVariantOf(record.paymentStatus)}
                      className="font-medium"
                    >
                      {t(`payment.status.${record.paymentStatus}`)}
                    </Text>
                    <Text
                      size="sm"
                      variant={record.amountOwed > 0 ? 'error' : 'success'}
                    >
                      {t('payment.owed', {
                        amount: formatMoney(record.amountOwed, locale),
                      })}
                    </Text>
                  </div>
                </div>

                {canEdit &&
                  record.status === 'received' &&
                  record.amountOwed > 0 && (
                    <div className="flex flex-wrap justify-end gap-sm border-t border-border pt-md">
                      <Button
                        variant="secondary"
                        fill="outline"
                        onClick={() =>
                          setPaymentDialog({ record, payment: null })
                        }
                      >
                        {t('payment.record')}
                      </Button>
                    </div>
                  )}

                {canEdit && record.status === 'waiting' && (
                  <div className="flex flex-wrap justify-end gap-sm border-t border-border pt-md">
                    <Button
                      variant="secondary"
                      fill="ghost"
                      onClick={() => handleCancelRecord(record)}
                    >
                      {t('cancel')}
                    </Button>
                    <Button
                      variant="secondary"
                      fill="outline"
                      onClick={() => handleEditRecord(record)}
                    >
                      {t('edit')}
                    </Button>
                    <Button
                      variant="secondary"
                      fill="outline"
                      onClick={() =>
                        setPaymentDialog({ record, payment: null })
                      }
                    >
                      {t('payment.record')}
                    </Button>
                    <Button onClick={() => setReceivingRecord(record)}>
                      {t('receive.title')}
                    </Button>
                  </div>
                )}

                <div className="flex flex-col gap-sm border-t border-border pt-md">
                  <Text size="sm" variant="muted">
                    {t('payment.list')}
                  </Text>
                  {record.payments.length === 0 && (
                    <Text size="sm" variant="muted">
                      {t('payment.none')}
                    </Text>
                  )}
                  {record.payments.map(payment => (
                    <div
                      key={payment.id}
                      className="flex flex-wrap items-center justify-between gap-md"
                    >
                      <div className="flex flex-col">
                        <Text className="font-medium">
                          {formatMoney(payment.amount, locale)}
                        </Text>
                        <Text size="sm" variant="muted">
                          {formatDate(payment.paidOn, locale)} ·{' '}
                          {t(`payment.sources.${payment.source}`)}
                        </Text>
                        {payment.cancelledAt && (
                          <Text size="sm" variant="muted">
                            {t('payment.cancelled', {
                              reason: payment.cancelReason ?? '',
                            })}
                          </Text>
                        )}
                      </div>
                      {canEdit &&
                        (record.status === 'waiting' ||
                          record.status === 'received') &&
                        !payment.cancelledAt && (
                          <Button
                            variant="secondary"
                            fill="ghost"
                            onClick={() =>
                              setPaymentDialog({ record, payment })
                            }
                          >
                            {t('payment.cancel')}
                          </Button>
                        )}
                    </div>
                  ))}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={paymentDialog !== null}
        onOpenChange={handlePaymentDialogOpenChange}
      >
        <DialogContent
          closeLabel={t('dialog.close')}
          className="max-h-dvh overflow-y-auto md:max-w-2xl"
        >
          {paymentDialog && paymentDialog.payment === null && (
            <PurchasePaymentForm
              mode="record"
              recordId={paymentDialog.record.id}
              amountOwed={paymentDialog.record.amountOwed}
              onCancel={handlePaymentDialogCancel}
              onSaved={handlePaymentSaved}
            />
          )}
          {paymentDialog && paymentDialog.payment !== null && (
            <PurchasePaymentForm
              mode="cancel"
              recordId={paymentDialog.record.id}
              paymentId={paymentDialog.payment.id}
              amount={paymentDialog.payment.amount}
              paidOn={paymentDialog.payment.paidOn}
              onCancel={handlePaymentDialogCancel}
              onSaved={handlePaymentSaved}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={receivingRecord !== null}
        onOpenChange={handleReceiveDialogOpenChange}
      >
        <DialogContent
          closeLabel={t('dialog.close')}
          className="max-h-dvh overflow-y-auto md:max-w-3xl"
        >
          {receivingRecord && (
            <ReceiveRecordForm
              record={receivingRecord}
              onCancel={handleReceiveCancel}
              onSaved={handleReceiveSaved}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog.isOpen} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          closeLabel={t('dialog.close')}
          className="max-h-dvh overflow-y-auto md:max-w-3xl"
        >
          {dialog.isOpen && (
            <PurchaseRecordForm
              record={dialog.record}
              suppliers={suppliers}
              items={items}
              mainSuppliers={page.mainSuppliers}
              onCancel={() => handleDialogOpenChange(false)}
              onSaved={handleSaved}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};
