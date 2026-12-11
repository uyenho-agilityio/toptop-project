'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useId, useState, type SyntheticEvent } from 'react';
import { Button, Heading, Input, Select, Text } from '@/components/commons';
import { PAYMENT_SOURCES } from '@/constants';
import { cancelPaymentInputSchema, recordPaymentInputSchema } from '@/schemas';
import { usePurchasePayments } from '@/hooks';
import type { PurchaseRecordView } from '@/types';
import {
  formatDate,
  formatMoney,
  groupMoneyInput,
  moneyInputDigits,
  vietnamToday,
} from '@/utils';

type RecordModeProps = {
  mode: 'record';
  recordId: string;
  /** The amount still owed on the record; a payment cannot be more (Q-PAY-2). */
  amountOwed: number;
  onCancel: () => void;
  onSaved: (record: PurchaseRecordView) => void;
};

type CancelModeProps = {
  mode: 'cancel';
  recordId: string;
  paymentId: string;
  amount: number;
  paidOn: string;
  onCancel: () => void;
  onSaved: (record: PurchaseRecordView) => void;
};

type PurchasePaymentFormProps = RecordModeProps | CancelModeProps;

// What the form says when it did not save: the Admin fixes the text and tries again.
type FormFailure = 'invalid' | 'overOwed' | 'reasonRequired' | null;

// The form of a payment on a purchase record (T-78). "record" adds a payment within the
// amount still owed; "cancel" cancels a wrong payment with a reason. Nothing is sent until
// the Admin confirms.
export const PurchasePaymentForm = (props: PurchasePaymentFormProps) => {
  const t = useTranslations('PurchaseRecords');
  const locale = useLocale() as 'en' | 'vi';
  const amountId = useId();
  const paidOnId = useId();
  const sourceId = useId();
  const noteId = useId();
  const reasonId = useId();
  const { recordPayment, cancelPayment, isSaving, isFailed } =
    usePurchasePayments();

  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(() => vietnamToday(new Date()));
  const [source, setSource] = useState<string>(PAYMENT_SOURCES[0]);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<FormFailure>(null);

  const sourceOptions = PAYMENT_SOURCES.map(value => ({
    value,
    label: t(`payment.sources.${value}`),
  }));

  // The fields a submit needs, read out of the props so the handler's dependencies are
  // plain values.
  const isCancel = props.mode === 'cancel';
  const recordId = props.recordId;
  const paymentId = props.mode === 'cancel' ? props.paymentId : '';
  const amountOwed = props.mode === 'record' ? props.amountOwed : 0;
  const onSaved = props.onSaved;

  const handleSubmit = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      setFailure(null);

      if (isCancel) {
        const parsed = cancelPaymentInputSchema.safeParse({ reason });
        if (!parsed.success) {
          setFailure('reasonRequired');
          return;
        }
        const saved = await cancelPayment(recordId, paymentId, parsed.data);
        if (saved) onSaved(saved);
        return;
      }

      const digits = moneyInputDigits(amount);
      const parsedAmount = /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
      const parsed = recordPaymentInputSchema.safeParse({
        amount: parsedAmount,
        paidOn,
        source,
        note: note.trim() === '' ? null : note.trim(),
      });
      if (!parsed.success) {
        setFailure('invalid');
        return;
      }
      if (parsed.data.amount > amountOwed) {
        setFailure('overOwed');
        return;
      }
      const saved = await recordPayment(recordId, parsed.data);
      if (saved) onSaved(saved);
    },
    [
      isCancel,
      recordId,
      paymentId,
      amountOwed,
      onSaved,
      amount,
      paidOn,
      source,
      note,
      reason,
      cancelPayment,
      recordPayment,
    ],
  );

  if (props.mode === 'cancel') {
    return (
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-xl">
        <Heading level={3}>{t('payment.cancelTitle')}</Heading>
        <Text size="sm" variant="muted">
          {t('payment.cancelIntro', {
            amount: formatMoney(props.amount, locale),
            paidOn: formatDate(props.paidOn, locale),
          })}
        </Text>
        <div className="flex flex-col gap-sm">
          <label htmlFor={reasonId} className="text-md font-medium">
            {t('payment.reason')}
          </label>
          <Input
            id={reasonId}
            value={reason}
            onChange={event => setReason(event.target.value)}
          />
        </div>
        {failure === 'reasonRequired' && (
          <Text variant="error" size="sm" role="alert">
            {t('payment.reasonRequired')}
          </Text>
        )}
        {isFailed && (
          <Text variant="error" size="sm" role="alert">
            {t('payment.failed')}
          </Text>
        )}
        <div className="flex justify-end gap-sm">
          <Button variant="secondary" fill="ghost" onClick={props.onCancel}>
            {t('payment.back')}
          </Button>
          <Button type="submit" disabled={isSaving}>
            {t('payment.cancelSave')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <Heading level={3}>{t('payment.recordTitle')}</Heading>
        <Text size="sm" variant="muted">
          {t('payment.owed', { amount: formatMoney(props.amountOwed, locale) })}
        </Text>
      </div>

      <div className="grid grid-cols-1 gap-xl md:grid-cols-2">
        <div className="flex flex-col gap-sm">
          <label htmlFor={amountId} className="text-md font-medium">
            {t('payment.amount')}
          </label>
          <Input
            id={amountId}
            inputMode="numeric"
            value={amount}
            onChange={event =>
              setAmount(groupMoneyInput(event.target.value, locale))
            }
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={paidOnId} className="text-md font-medium">
            {t('payment.paidOn')}
          </label>
          <Input
            id={paidOnId}
            type="date"
            value={paidOn}
            onChange={event => setPaidOn(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={sourceId} className="text-md font-medium">
            {t('payment.source')}
          </label>
          <Select
            id={sourceId}
            aria-label={t('payment.source')}
            value={source}
            onChange={setSource}
            options={sourceOptions}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={noteId} className="text-md font-medium">
            {t('payment.note')}
          </label>
          <Input
            id={noteId}
            value={note}
            onChange={event => setNote(event.target.value)}
          />
        </div>
      </div>

      {failure === 'invalid' && (
        <Text variant="error" size="sm" role="alert">
          {t('payment.invalid')}
        </Text>
      )}
      {failure === 'overOwed' && (
        <Text variant="error" size="sm" role="alert">
          {t('payment.overOwed')}
        </Text>
      )}
      {isFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('payment.failed')}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="ghost" onClick={props.onCancel}>
          {t('payment.back')}
        </Button>
        <Button type="submit" disabled={isSaving}>
          {t('payment.save')}
        </Button>
      </div>
    </form>
  );
};
