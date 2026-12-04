'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useId, useState, type FormEvent } from 'react';
import { Alert, Button, Card, Heading, Text } from '@/components/commons';
import {
  MANUAL_ENTRY_RECORD_TYPES,
  type ManualEntryRecordType,
} from '@/constants';
import { manualEntryInputSchema, type ManualEntryInputText } from '@/schemas';
import { createManualEntry, HttpError } from '@/services';
import type { ShopView } from '@/types';
import { ManualEntryConfirm, type ConfirmRow } from './ManualEntryConfirm';
import {
  ManualEntryFields,
  type FieldErrors,
  type FieldValues,
  type LineValues,
} from './ManualEntryFields';

type ManualEntryFormProps = {
  /** The Business's shops; only the active ones take records. */
  shops: ShopView[];
};

type Draft = {
  recordType: ManualEntryRecordType;
  shopId: string;
  /** The text of each record type's fields, kept while the Admin switches. */
  values: Record<ManualEntryRecordType, FieldValues>;
  /** The lines of an order (at least one). */
  lines: LineValues[];
};

const emptyLine = (): LineValues => ({
  sku: '',
  productName: '',
  quantity: '',
  unitPrice: '',
  discount: '',
});

const emptyValues = (): Record<ManualEntryRecordType, FieldValues> => ({
  order: {
    platformOrderId: '',
    orderTime: '',
    status: 'completed',
    buyerNote: '',
  },
  ad_spend: {
    spendDate: '',
    campaignId: '',
    campaignName: '',
    spend: '',
    impressions: '',
    clicks: '',
    attributedRevenue: '',
  },
  settlement_line: {
    settlementId: '',
    settledDate: '',
    platformOrderId: '',
    lineReference: '',
    grossAmount: '',
    platformFee: '',
    transactionFee: '',
    shippingFee: '',
    adjustments: '',
    withheldTax: '',
    netAmount: '',
  },
});

const initialDraft = (shopId: string): Draft => ({
  recordType: 'order',
  shopId,
  values: emptyValues(),
  lines: [emptyLine()],
});

// The text the form holds, as the API receives it. The schema reads it, so a value
// valid here is valid on the server.
const buildInput = (draft: Draft): ManualEntryInputText => {
  const { recordType, shopId, values, lines } = draft;
  if (recordType === 'order')
    return {
      recordType,
      shopId,
      entry: { ...values.order, lines },
    } as ManualEntryInputText;
  return {
    recordType,
    shopId,
    entry: values[recordType],
  } as ManualEntryInputText;
};

// The code of each field that the schema refuses, keyed as the fields are named.
// The shop is checked here: an empty shop is `shopRequired`.
const errorsFor = (
  input: ManualEntryInputText,
  shopId: string,
): FieldErrors => {
  const errors: FieldErrors = {};
  if (!shopId) errors.shopId = 'shopRequired';
  const result = manualEntryInputSchema.safeParse(input);
  if (result.success) return errors;
  for (const issue of result.error.issues) {
    if (issue.path[0] !== 'entry') continue;
    const key = issue.path.slice(1).map(String).join('.');
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
};

// The message for a save the server refused: a duplicate (409) or an inactive
// shop (422) has its own text; anything else is a general failure.
const saveFailureMessage = (
  error: unknown,
  recordType: ManualEntryRecordType,
  t: ReturnType<typeof useTranslations<'ManualEntry'>>,
): string => {
  if (error instanceof HttpError && error.status === 409)
    return t(`failures.duplicate.${recordType}`);
  if (error instanceof HttpError && error.status === 422)
    return t('failures.shopInactive');
  return t('failures.failed');
};

// The errors to show: every one after a submit, otherwise those of the fields the
// Admin has left (lost focus on).
const visibleErrors = (
  errors: FieldErrors,
  touched: ReadonlySet<string>,
  isSubmitted: boolean,
): FieldErrors =>
  Object.fromEntries(
    Object.entries(errors).filter(([key]) => isSubmitted || touched.has(key)),
  );

export const ManualEntryForm = ({ shops }: ManualEntryFormProps) => {
  const t = useTranslations('ManualEntry');
  const groupId = useId();
  const typeGroupId = useId();
  const activeShops = shops.filter(shop => shop.status === 'active');
  const [draft, setDraft] = useState<Draft>(() =>
    initialDraft(activeShops[0]?.id ?? ''),
  );
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const input = buildInput(draft);
  const errors = errorsFor(input, draft.shopId);
  const shownErrors = visibleErrors(errors, touched, isSubmitted);
  const { recordType } = draft;
  const shopName = shops.find(shop => shop.id === draft.shopId)?.name ?? '';

  const selectRecordType = useCallback((next: ManualEntryRecordType) => {
    setDraft(current => ({ ...current, recordType: next }));
    setTouched(new Set());
    setIsSubmitted(false);
    setIsSaved(false);
  }, []);

  const selectShop = useCallback((shopId: string) => {
    setDraft(current => ({ ...current, shopId }));
  }, []);

  const changeValue = useCallback((key: string, value: string) => {
    setDraft(current => ({
      ...current,
      values: {
        ...current.values,
        [current.recordType]: {
          ...current.values[current.recordType],
          [key]: value,
        },
      },
    }));
  }, []);

  const changeLine = useCallback(
    (index: number, field: string, value: string) => {
      setDraft(current => ({
        ...current,
        lines: current.lines.map((line, position) =>
          position === index ? { ...line, [field]: value } : line,
        ),
      }));
    },
    [],
  );

  const addLine = useCallback(() => {
    setDraft(current => ({
      ...current,
      lines: [...current.lines, emptyLine()],
    }));
  }, []);

  const removeLine = useCallback((index: number) => {
    setDraft(current => ({
      ...current,
      lines: current.lines.filter((_, position) => position !== index),
    }));
  }, []);

  const markTouched = useCallback((key: string) => {
    setTouched(current => new Set(current).add(key));
  }, []);

  // Review checks the whole entry and opens the confirmation. Nothing is sent here.
  const reviewEntry = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setIsSubmitted(true);
      setFailure(null);
      if (Object.keys(errors).length === 0) setIsConfirmOpen(true);
    },
    [errors],
  );

  // The one request of the form: sent only after the Admin confirms.
  const saveEntry = async () => {
    setIsSaving(true);
    setFailure(null);
    try {
      await createManualEntry(input);
      setIsConfirmOpen(false);
      setIsSaved(true);
      setTouched(new Set());
      setIsSubmitted(false);
      setDraft(current => ({
        ...current,
        values: emptyValues(),
        lines: [emptyLine()],
      }));
    } catch (error) {
      setFailure(saveFailureMessage(error, recordType, t));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmRows = (): ConfirmRow[] => {
    const values = draft.values[recordType];
    const keyRows: ConfirmRow[] =
      recordType === 'order'
        ? [
            {
              label: t('fields.platformOrderId'),
              value: values.platformOrderId ?? '',
            },
            { label: t('fields.orderTime'), value: values.orderTime ?? '' },
            { label: t('confirm.lines'), value: String(draft.lines.length) },
          ]
        : recordType === 'ad_spend'
          ? [
              { label: t('fields.spendDate'), value: values.spendDate ?? '' },
              {
                label: t('fields.campaignName'),
                value: values.campaignName ?? '',
              },
              { label: t('fields.spend'), value: values.spend ?? '' },
            ]
          : [
              {
                label: t('fields.settlementId'),
                value: values.settlementId ?? '',
              },
              {
                label: t('fields.settledDate'),
                value: values.settledDate ?? '',
              },
              { label: t('fields.netAmount'), value: values.netAmount ?? '' },
            ];
    return [
      { label: t('confirm.type'), value: t(`types.${recordType}`) },
      { label: t('confirm.shop'), value: shopName },
      ...keyRows,
    ];
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <Heading level={2}>{t('title')}</Heading>
        <Text variant="muted">{t('description')}</Text>
      </div>

      {isSaved && (
        <Alert variant="success" fill="soft" role="status">
          {t('saved')}
        </Alert>
      )}

      {activeShops.length === 0 ? (
        <Alert variant="warning" role="status">
          {t('noShops')}
        </Alert>
      ) : (
        <Card>
          <form
            onSubmit={reviewEntry}
            noValidate
            className="flex flex-col gap-xl"
          >
            <div
              role="group"
              aria-labelledby={typeGroupId}
              className="flex flex-col gap-sm"
            >
              <span id={typeGroupId} className="text-sm font-medium">
                {t('typeLabel')}
              </span>
              <div className="flex flex-wrap gap-sm">
                {MANUAL_ENTRY_RECORD_TYPES.map(type => {
                  const isSelected = recordType === type;
                  return (
                    <Button
                      key={type}
                      variant="primary"
                      fill={isSelected ? 'solid' : 'outline'}
                      size="sm"
                      aria-pressed={isSelected}
                      onClick={() => selectRecordType(type)}
                    >
                      {t(`types.${type}`)}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div
              role="group"
              aria-labelledby={groupId}
              className="flex flex-col gap-sm"
            >
              <span id={groupId} className="text-sm font-medium">
                {t('shopLabel')}
              </span>
              <div className="flex flex-wrap gap-sm">
                {activeShops.map(shop => {
                  const isSelected = draft.shopId === shop.id;
                  return (
                    <Button
                      key={shop.id}
                      variant="primary"
                      fill={isSelected ? 'solid' : 'outline'}
                      size="sm"
                      aria-pressed={isSelected}
                      onClick={() => selectShop(shop.id)}
                    >
                      {shop.name}
                    </Button>
                  );
                })}
              </div>
              {shownErrors.shopId && (
                <Text as="span" size="sm" variant="error">
                  {t(`errors.${shownErrors.shopId}`)}
                </Text>
              )}
            </div>

            <ManualEntryFields
              recordType={recordType}
              values={draft.values[recordType]}
              lines={draft.lines}
              errors={shownErrors}
              onValueChange={changeValue}
              onLineChange={changeLine}
              onBlur={markTouched}
              onAddLine={addLine}
              onRemoveLine={removeLine}
            />

            <div className="flex justify-end">
              <Button type="submit">{t('review')}</Button>
            </div>
          </form>
        </Card>
      )}

      <ManualEntryConfirm
        isOpen={isConfirmOpen}
        rows={confirmRows()}
        isSaving={isSaving}
        failure={failure}
        onConfirm={saveEntry}
        onOpenChange={setIsConfirmOpen}
      />
    </div>
  );
};
