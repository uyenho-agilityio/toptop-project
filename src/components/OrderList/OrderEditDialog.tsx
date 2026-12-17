'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, Select } from '@/components/commons';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui';
import {
  MANUAL_ORDER_OUTCOMES,
  ORDER_STATUSES,
  type ManualOrderOutcome,
  type OrderOutcome,
} from '@/constants';
import { updateManualOrder } from '@/services';
import type { OrderListRow, OrderStatus } from '@/types';

type OrderEditDialogProps = {
  /** The hand-entered order to change; the dialog is open while it is set. */
  row: OrderListRow | null;
  onOpenChange: (isOpen: boolean) => void;
  /** Called with the saved status and outcome, so the row shows them at once. */
  onSaved: (saved: { status: OrderStatus; outcome: OrderOutcome }) => void;
};

// Only a cancelled or returned order takes an outcome (spec m4-sales.md, T-139).
const ENDED_STATUSES: readonly OrderStatus[] = ['cancelled', 'returned'];

// The Admin changes the status and, for an ended order, the outcome of a hand-entered
// order from the list (T-54), through PATCH /api/manual-orders/[id].
export const OrderEditDialog = ({
  row,
  onOpenChange,
  onSaved,
}: OrderEditDialogProps) => {
  const t = useTranslations('OrderList');
  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      {row && (
        <DialogContent closeLabel={t('close')}>
          <EditForm
            key={row.lineId}
            row={row}
            onOpenChange={onOpenChange}
            onSaved={onSaved}
          />
        </DialogContent>
      )}
    </Dialog>
  );
};

const EditForm = ({
  row,
  onOpenChange,
  onSaved,
}: {
  row: OrderListRow;
  onOpenChange: (isOpen: boolean) => void;
  onSaved: OrderEditDialogProps['onSaved'];
}) => {
  const t = useTranslations('OrderList');
  const [status, setStatus] = useState<OrderStatus>(row.status);
  const [outcome, setOutcome] = useState<ManualOrderOutcome | ''>('');
  const [isFailed, setIsFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isEnded = ENDED_STATUSES.includes(status);
  const statusOptions = ORDER_STATUSES.map(value => ({
    value,
    label: t(`statusText.${value}`),
  }));
  const outcomeOptions = [
    { value: '', label: t('noOutcome') },
    ...MANUAL_ORDER_OUTCOMES.map(value => ({
      value,
      label: t(`outcomeText.${value}`),
    })),
  ];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setIsFailed(false);
    const chosenOutcome = isEnded && outcome !== '' ? outcome : undefined;
    try {
      // The server answers the outcome it stored (valid for an order not ended).
      const saved = await updateManualOrder(row.orderId, {
        status,
        ...(chosenOutcome && { outcome: chosenOutcome }),
      });
      onSaved({ status, outcome: saved.outcome as OrderOutcome });
      onOpenChange(false);
    } catch {
      setIsFailed(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-md">
      <DialogTitle>{t('editTitle')}</DialogTitle>
      <p className="text-sm text-muted-foreground">
        {row.platformOrderId} · {row.sku}
      </p>
      <label className="flex flex-col gap-xs text-sm">
        {t('newStatus')}
        <Select
          aria-label={t('newStatus')}
          value={status}
          onChange={value => setStatus(value as OrderStatus)}
          options={statusOptions}
        />
      </label>
      {isEnded && (
        <label className="flex flex-col gap-xs text-sm">
          {t('newOutcome')}
          <Select
            aria-label={t('newOutcome')}
            value={outcome}
            onChange={value => setOutcome(value as ManualOrderOutcome | '')}
            options={outcomeOptions}
          />
        </label>
      )}
      {isFailed && (
        <p role="alert" className="text-sm text-error">
          {t('saveFailed')}
        </p>
      )}
      <div className="flex justify-end gap-sm">
        <Button
          type="button"
          variant="secondary"
          onClick={() => onOpenChange(false)}
        >
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSaving}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
};
