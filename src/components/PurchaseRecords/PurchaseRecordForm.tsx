'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { DialogDescription, DialogTitle } from '@/components/ui';
import {
  createPurchaseRecordInputSchema,
  type CreatePurchaseRecordInput,
} from '@/schemas';
import { createPurchaseRecord, updatePurchaseRecord } from '@/services';
import type {
  PurchaseItemOption,
  PurchaseRecordView,
  SupplierView,
} from '@/types';
import {
  addDays,
  formatMoney,
  groupMoneyInput,
  moneyInputDigits,
  vietnamToday,
} from '@/utils';

type PurchaseRecordFormProps = {
  /** The record to change; null when adding a purchase. */
  record: PurchaseRecordView | null;
  suppliers: SupplierView[];
  items: PurchaseItemOption[];
  /** The main supplier of each item (Q-SUP-1), by item id. */
  mainSuppliers: Record<string, string>;
  /**
   * A new purchase started from the Products-to-reorder list (T-71): one line with the item
   * and the suggested quantity, and the supplier when the item has a main one.
   */
  prefill?: PurchasePrefill | null;
  onCancel: () => void;
  onSaved: () => void;
};

export type PurchasePrefill = {
  skuId: string;
  quantity: number;
  supplierId: string | null;
};

// One line as the form holds it: text until the Admin confirms.
type LineDraft = {
  key: number;
  skuId: string;
  quantity: string;
  unitKind: 'stock' | 'purchase';
  unitPrice: string;
};

type Step = 'edit' | 'review';
type FormFailure = 'missing' | 'invalid' | 'failed';

const draftFromRecord = (
  record: PurchaseRecordView,
  locale: 'en' | 'vi',
): LineDraft[] =>
  record.lines.map((line, index) => ({
    key: index,
    skuId: line.skuId,
    quantity: String(line.quantity),
    unitKind: line.unitKind,
    unitPrice: groupMoneyInput(String(line.unitPrice), locale),
  }));

const blankLine = (key: number): LineDraft => ({
  key,
  skuId: '',
  quantity: '',
  unitKind: 'stock',
  unitPrice: '',
});

// The form's text as the create schema reads it. An empty deposit is 0 and an empty due
// date is none.
const toInput = (
  supplierId: string,
  orderDate: string,
  dueDate: string,
  deposit: string,
  lines: LineDraft[],
): CreatePurchaseRecordInput | null => {
  const parsed = createPurchaseRecordInputSchema.safeParse({
    supplierId,
    orderDate,
    dueDate: dueDate === '' ? null : dueDate,
    depositAmount:
      moneyInputDigits(deposit) === '' ? 0 : Number(moneyInputDigits(deposit)),
    lines: lines.map(line => ({
      skuId: line.skuId,
      quantity: Number(line.quantity),
      unitKind: line.unitKind,
      unitPrice: Number(moneyInputDigits(line.unitPrice)),
    })),
  });
  return parsed.success ? parsed.data : null;
};

// The total of the lines the Admin typed, in whole VND.
const totalOfLines = (lines: LineDraft[]) =>
  lines.reduce(
    (sum, line) =>
      sum + Number(line.quantity) * Number(moneyInputDigits(line.unitPrice)),
    0,
  );

// The form for a purchase record (T-77). It has two steps: the Admin fills the form, then
// checks a summary and confirms. Nothing is sent before the confirmation.
export const PurchaseRecordForm = ({
  record,
  suppliers,
  items,
  mainSuppliers,
  prefill,
  onCancel,
  onSaved,
}: PurchaseRecordFormProps) => {
  const t = useTranslations('PurchaseRecords');
  const locale = useLocale() as 'en' | 'vi';
  const supplierId = useId();
  const orderId = useId();
  const dueId = useId();
  const depositId = useId();
  const [chosenSupplier, setChosenSupplier] = useState(
    record?.supplierId ?? prefill?.supplierId ?? '',
  );
  const [orderDate, setOrderDate] = useState(
    record?.orderDate ?? vietnamToday(new Date()),
  );
  const [dueDate, setDueDate] = useState(record?.dueDate ?? '');
  const [deposit, setDeposit] = useState(
    record ? groupMoneyInput(String(record.depositAmount), locale) : '',
  );
  const [lines, setLines] = useState<LineDraft[]>(() => {
    if (record) return draftFromRecord(record, locale);
    if (prefill)
      return [
        {
          key: 0,
          skuId: prefill.skuId,
          quantity: String(prefill.quantity),
          unitKind: 'stock',
          unitPrice: '',
        },
      ];
    return [blankLine(0)];
  });
  const [nextKey, setNextKey] = useState(record ? record.lines.length : 1);
  const [step, setStep] = useState<Step>('edit');
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const creditDaysOf = (id: string) =>
    suppliers.find(supplier => supplier.id === id)?.creditDays ?? null;

  // Choosing a supplier fills the due date from its credit days (Q-PAY-3).
  const chooseSupplier = (id: string) => {
    setChosenSupplier(id);
    const creditDays = creditDaysOf(id);
    setDueDate(creditDays === null ? '' : addDays(orderDate, creditDays));
  };

  // A new order date moves a due date that the credit days filled in.
  const changeOrderDate = (value: string) => {
    setOrderDate(value);
    const creditDays = creditDaysOf(chosenSupplier);
    if (creditDays !== null) setDueDate(addDays(value, creditDays));
  };

  const updateLine = (key: number, change: Partial<LineDraft>) =>
    setLines(current =>
      current.map(line => (line.key === key ? { ...line, ...change } : line)),
    );

  // Choosing an item pre-fills the supplier with its main supplier, when none is chosen.
  const chooseItem = (key: number, skuId: string) => {
    updateLine(key, { skuId, unitKind: 'stock' });
    const main = mainSuppliers[skuId];
    if (chosenSupplier === '' && main) chooseSupplier(main);
  };

  const addLine = () => {
    setLines(current => [...current, blankLine(nextKey)]);
    setNextKey(key => key + 1);
  };

  const removeLine = (key: number) =>
    setLines(current => current.filter(line => line.key !== key));

  // Moves from the form to the summary, when every value is valid.
  const handleReview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    const input = toInput(chosenSupplier, orderDate, dueDate, deposit, lines);
    if (!input) {
      setFailure(
        chosenSupplier === '' || lines.some(line => line.skuId === '')
          ? 'missing'
          : 'invalid',
      );
      return;
    }
    setStep('review');
  };

  // Sends the purchase once the Admin confirms it.
  const handleConfirm = async () => {
    const input = toInput(chosenSupplier, orderDate, dueDate, deposit, lines);
    if (!input) {
      setStep('edit');
      setFailure('invalid');
      return;
    }
    setFailure(null);
    setIsSaving(true);
    try {
      if (record) await updatePurchaseRecord(record.id, input);
      else await createPurchaseRecord(input);
      onSaved();
    } catch {
      setFailure('failed');
    } finally {
      setIsSaving(false);
    }
  };

  const failureMessage: Record<FormFailure, string> = {
    missing: t('dialog.missing'),
    invalid: t('dialog.invalid'),
    failed: t('dialog.failed'),
  };

  const supplierName =
    suppliers.find(supplier => supplier.id === chosenSupplier)?.name ?? '';

  if (step === 'review') {
    const total = totalOfLines(lines);
    return (
      <div className="flex flex-col gap-xl">
        <div className="flex flex-col gap-sm">
          <DialogTitle className="text-lg">
            {t('dialog.summaryTitle')}
          </DialogTitle>
          <DialogDescription>{supplierName}</DialogDescription>
        </div>
        <ul className="flex flex-col gap-sm">
          {lines.map(line => {
            const item = items.find(option => option.skuId === line.skuId);
            const unitPrice = Number(moneyInputDigits(line.unitPrice));
            return (
              <li key={line.key} className="flex justify-between gap-md">
                <span>
                  {item?.code} · {line.quantity}{' '}
                  {line.unitKind === 'purchase'
                    ? item?.purchaseUnit?.name
                    : item?.unit}
                </span>
                <span>
                  {t('dialog.lineTotal')}:{' '}
                  {formatMoney(Number(line.quantity) * unitPrice, locale)}
                </span>
              </li>
            );
          })}
        </ul>
        <Text>
          {t('dialog.total')}: {formatMoney(total, locale)}
        </Text>
        {failure && (
          <Text variant="error" size="sm" role="alert">
            {failureMessage[failure]}
          </Text>
        )}
        <div className="flex justify-end gap-md">
          <Button
            variant="secondary"
            fill="ghost"
            disabled={isSaving}
            onClick={() => setStep('edit')}
          >
            {t('dialog.back')}
          </Button>
          <Button onClick={handleConfirm} disabled={isSaving}>
            {t('dialog.confirm')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleReview} noValidate className="flex flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <DialogTitle className="text-lg">
          {record ? t('dialog.editTitle') : t('dialog.addTitle')}
        </DialogTitle>
        <DialogDescription>{t('dialog.intro')}</DialogDescription>
      </div>

      <div className="grid grid-cols-1 gap-xl md:grid-cols-2">
        <div className="flex flex-col gap-sm">
          <label htmlFor={supplierId} className="text-md font-medium">
            {t('dialog.supplier')}
          </label>
          <Select
            id={supplierId}
            aria-label={t('dialog.supplier')}
            value={chosenSupplier}
            onChange={chooseSupplier}
            options={suppliers.map(supplier => ({
              value: supplier.id,
              label: supplier.name,
            }))}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={orderId} className="text-md font-medium">
            {t('dialog.orderDate')}
          </label>
          <Input
            id={orderId}
            type="date"
            value={orderDate}
            onChange={event => changeOrderDate(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={dueId} className="text-md font-medium">
            {t('dialog.dueDate')}
          </label>
          <Input
            id={dueId}
            type="date"
            value={dueDate}
            onChange={event => setDueDate(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={depositId} className="text-md font-medium">
            {t('dialog.deposit')}
          </label>
          <Input
            id={depositId}
            inputMode="numeric"
            value={deposit}
            onChange={event =>
              setDeposit(groupMoneyInput(event.target.value, locale))
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-md">
        {lines.map((line, index) => {
          const n = index + 1;
          const item = items.find(option => option.skuId === line.skuId);
          const unitOptions = [
            { value: 'stock', label: item?.unit ?? '' },
            ...(item?.purchaseUnit
              ? [{ value: 'purchase', label: item.purchaseUnit.name }]
              : []),
          ];
          return (
            <div
              key={line.key}
              className="grid grid-cols-1 gap-md md:grid-cols-[3fr_0.6fr_0.8fr_1.2fr_auto]"
            >
              <Select
                aria-label={t('dialog.item', { n })}
                value={line.skuId}
                onChange={skuId => chooseItem(line.key, skuId)}
                options={items.map(option => ({
                  value: option.skuId,
                  label: `${option.code} · ${option.name}`,
                }))}
              />
              <Input
                aria-label={t('dialog.quantity', { n })}
                size="sm"
                inputMode="numeric"
                value={line.quantity}
                onChange={event =>
                  updateLine(line.key, { quantity: event.target.value })
                }
              />
              <Select
                aria-label={t('dialog.unit', { n })}
                value={line.unitKind}
                onChange={value =>
                  updateLine(line.key, {
                    unitKind: value === 'purchase' ? 'purchase' : 'stock',
                  })
                }
                options={unitOptions}
              />
              <Input
                aria-label={t('dialog.unitPrice', { n })}
                size="sm"
                inputMode="numeric"
                value={line.unitPrice}
                onChange={event =>
                  updateLine(line.key, {
                    unitPrice: groupMoneyInput(event.target.value, locale),
                  })
                }
              />
              {lines.length > 1 && (
                <Button
                  variant="secondary"
                  fill="ghost"
                  aria-label={t('dialog.removeLine', { n })}
                  onClick={() => removeLine(line.key)}
                >
                  ×
                </Button>
              )}
            </div>
          );
        })}
        <div>
          <Button variant="secondary" fill="outline" onClick={addLine}>
            {t('dialog.addLine')}
          </Button>
        </div>
      </div>

      {failure && (
        <Text variant="error" size="sm" role="alert">
          {failureMessage[failure]}
        </Text>
      )}

      <div className="flex justify-end gap-md">
        <Button variant="secondary" fill="ghost" onClick={onCancel}>
          {t('dialog.close')}
        </Button>
        <Button type="submit">{t('dialog.review')}</Button>
      </div>
    </form>
  );
};
