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
import { isEndedOrder } from '@/utils';
import { ManualEntryConfirm, type ConfirmRow } from './ManualEntryConfirm';
import {
  ManualEntryFields,
  type FieldErrors,
  type FieldValues,
  type LineValues,
} from './ManualEntryFields';
import {
  AD_SPEND,
  emptyRow,
  ORDER_HEADER,
  ORDER_LINE,
  SETTLEMENT,
  SUMMARY_KEYS,
  type FieldSpec,
  type RowRecordType,
} from './specs';

type ManualEntryFormProps = {
  /** The Business's shops; only the active ones take records. */
  shops: ShopView[];
};

type Draft = {
  recordType: ManualEntryRecordType;
  shopId: string;
  /** The order header (one per order). */
  header: FieldValues;
  /** The lines of an order (at least one). */
  lines: LineValues[];
  /** The rows of each table that saves one record per row. */
  rows: Record<RowRecordType, FieldValues[]>;
};

const ROW_SPECS: Record<RowRecordType, FieldSpec[]> = {
  ad_spend: AD_SPEND,
  settlement_line: SETTLEMENT,
};

const newHeader = (): FieldValues => ({
  ...emptyRow(ORDER_HEADER),
  status: 'completed',
});

const newRows = (): Record<RowRecordType, FieldValues[]> => ({
  ad_spend: [emptyRow(AD_SPEND)],
  settlement_line: [emptyRow(SETTLEMENT)],
});

const initialDraft = (shopId: string): Draft => ({
  recordType: 'order',
  shopId,
  header: newHeader(),
  lines: [emptyRow(ORDER_LINE)],
  rows: newRows(),
});

// The text the form holds, as the API receives it. The schema reads it, so a value
// valid here is valid on the server.
const buildOrderInput = (draft: Draft): ManualEntryInputText => {
  // The outcome is sent only for an ended order and only when one is chosen (T-139).
  const { outcome, ...header } = draft.header;
  const chosen =
    outcome && isEndedOrder(header.status ?? '') ? { outcome } : {};
  return {
    recordType: 'order',
    shopId: draft.shopId,
    entry: { ...header, ...chosen, lines: draft.lines },
  } as ManualEntryInputText;
};

const buildRowInput = (
  recordType: RowRecordType,
  shopId: string,
  row: FieldValues,
): ManualEntryInputText =>
  ({ recordType, shopId, entry: row }) as ManualEntryInputText;

// The code of each field the schema refuses, keyed as the fields are named in the
// entry: `spendDate`, or `lines.0.quantity`.
const entryErrors = (input: ManualEntryInputText): FieldErrors => {
  const errors: FieldErrors = {};
  const result = manualEntryInputSchema.safeParse(input);
  if (result.success) return errors;
  for (const issue of result.error.issues) {
    if (issue.path[0] !== 'entry') continue;
    const key = issue.path.slice(1).map(String).join('.');
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
};

// Every error of the draft. A table row is checked on its own, so its keys are
// `rows.<index>.<field>`. The shop is checked here: an empty shop is `shopRequired`.
const errorsFor = (draft: Draft): FieldErrors => {
  const { recordType, shopId } = draft;
  const errors: FieldErrors = {};
  if (!shopId) errors.shopId = 'shopRequired';
  if (recordType === 'order')
    return { ...errors, ...entryErrors(buildOrderInput(draft)) };
  draft.rows[recordType].forEach((row, index) => {
    for (const [key, code] of Object.entries(
      entryErrors(buildRowInput(recordType, shopId, row)),
    ))
      errors[`rows.${index}.${key}`] = code;
  });
  return errors;
};

// One request to send: its input, and the row it came from (0 for an order).
type PendingSave = { index: number; input: ManualEntryInputText };

// The saves a draft makes: one for an order, one per row for the other types.
const pendingSaves = (draft: Draft): PendingSave[] => {
  const { recordType, shopId } = draft;
  if (recordType === 'order')
    return [{ index: 0, input: buildOrderInput(draft) }];
  return draft.rows[recordType].map((row, index) => ({
    index,
    input: buildRowInput(recordType, shopId, row),
  }));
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

  const errors = errorsFor(draft);
  const shownErrors = visibleErrors(errors, touched, isSubmitted);
  const { recordType } = draft;
  const shopName =
    activeShops.find(shop => shop.id === draft.shopId)?.name ?? '';

  const selectRecordType = useCallback((next: ManualEntryRecordType) => {
    setDraft(current => ({ ...current, recordType: next }));
    setTouched(new Set());
    setIsSubmitted(false);
    setIsSaved(false);
  }, []);

  const selectShop = useCallback((shopId: string) => {
    setDraft(current => ({ ...current, shopId }));
  }, []);

  const changeHeader = useCallback((key: string, value: string) => {
    setDraft(current => ({
      ...current,
      header: { ...current.header, [key]: value },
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
      lines: [...current.lines, emptyRow(ORDER_LINE)],
    }));
  }, []);

  const removeLine = useCallback((index: number) => {
    setDraft(current => ({
      ...current,
      lines: current.lines.filter((_, position) => position !== index),
    }));
  }, []);

  const changeRow = useCallback(
    (index: number, field: string, value: string) => {
      setDraft(current => {
        if (current.recordType === 'order') return current;
        const type = current.recordType;
        return {
          ...current,
          rows: {
            ...current.rows,
            [type]: current.rows[type].map((row, position) =>
              position === index ? { ...row, [field]: value } : row,
            ),
          },
        };
      });
    },
    [],
  );

  const addRow = useCallback(() => {
    setDraft(current => {
      if (current.recordType === 'order') return current;
      const type = current.recordType;
      return {
        ...current,
        rows: {
          ...current.rows,
          [type]: [...current.rows[type], emptyRow(ROW_SPECS[type])],
        },
      };
    });
  }, []);

  const removeRow = useCallback((index: number) => {
    setDraft(current => {
      if (current.recordType === 'order') return current;
      const type = current.recordType;
      return {
        ...current,
        rows: {
          ...current.rows,
          [type]: current.rows[type].filter(
            (_, position) => position !== index,
          ),
        },
      };
    });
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

  // Sends the saves one after another, only after the Admin confirms. A saved row
  // leaves the table; the first refused one stops the run and stays for correction.
  const saveEntry = async () => {
    setIsSaving(true);
    setFailure(null);
    const saved = new Set<number>();
    let failureText: string | null = null;
    for (const save of pendingSaves(draft)) {
      try {
        await createManualEntry(save.input);
        saved.add(save.index);
      } catch (error) {
        const message = saveFailureMessage(error, recordType, t);
        failureText =
          recordType === 'order'
            ? message
            : t('failures.row', { number: save.index + 1, message });
        break;
      }
    }

    if (saved.size > 0) {
      setIsSaved(true);
      setTouched(new Set());
      setIsSubmitted(false);
    }
    setDraft(current => {
      if (current.recordType === 'order')
        return saved.size > 0
          ? {
              ...current,
              header: newHeader(),
              lines: [emptyRow(ORDER_LINE)],
            }
          : current;
      const type = current.recordType;
      const remaining = current.rows[type].filter(
        (_, position) => !saved.has(position),
      );
      return {
        ...current,
        rows: {
          ...current.rows,
          [type]:
            remaining.length > 0 ? remaining : [emptyRow(ROW_SPECS[type])],
        },
      };
    });
    setFailure(failureText);
    setIsConfirmOpen(failureText !== null);
    setIsSaving(false);
  };

  const confirmRows = (): ConfirmRow[] => {
    const shared: ConfirmRow[] = [
      { label: t('confirm.type'), value: t(`types.${recordType}`) },
      { label: t('confirm.shop'), value: shopName },
    ];
    if (recordType === 'order')
      return [
        ...shared,
        {
          label: t('fields.platformOrderId'),
          value: draft.header.platformOrderId ?? '',
        },
        { label: t('fields.orderTime'), value: draft.header.orderTime ?? '' },
        { label: t('confirm.lines'), value: String(draft.lines.length) },
      ];
    const keys = SUMMARY_KEYS[recordType];
    return [
      ...shared,
      ...draft.rows[recordType].map((row, index) => ({
        label: t('row', { number: index + 1 }),
        value: keys
          .map(key => row[key] ?? '')
          .filter(Boolean)
          .join(' · '),
      })),
    ];
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-xl">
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
            className="flex min-w-0 flex-col gap-xl"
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
              header={draft.header}
              lines={draft.lines}
              rows={recordType === 'order' ? [] : draft.rows[recordType]}
              errors={shownErrors}
              onHeaderChange={changeHeader}
              onLineChange={changeLine}
              onAddLine={addLine}
              onRemoveLine={removeLine}
              onRowChange={changeRow}
              onAddRow={addRow}
              onRemoveRow={removeRow}
              onBlur={markTouched}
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
