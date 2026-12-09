'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { DialogDescription, DialogTitle } from '@/components/ui';
import {
  INVENTORY_EDIT_STATUSES,
  MAX_OPTION_COUNT,
  TRACKING_MODES,
  type InventoryItemStatus,
  type TrackingMode,
} from '@/constants';
import {
  createInventoryItemInputSchema,
  updateInventoryItemInputSchema,
} from '@/schemas';
import {
  createInventoryItem,
  HttpError,
  updateInventoryItem,
} from '@/services';
import type { InventoryCategoryOption, InventoryItemView } from '@/types';
import { formatVndInput, parseVnd } from '@/utils';

type InventoryItemFormProps = {
  item: InventoryItemView | null;
  categories: readonly InventoryCategoryOption[];
  onCancel: () => void;
  onSaved: () => void;
};

// Why a save did not happen; each one has its own sentence on screen.
type FormFailure =
  | 'missing'
  | 'price'
  | 'code'
  | 'taken'
  | 'factor'
  | 'variant'
  | 'attribute'
  | 'failed';

// The configuration typed in the form (T-66), before it is checked and sent.
type AttributeText = {
  trackingMode: TrackingMode;
  names: string[];
  values: string[];
  purchaseName: string;
  purchaseFactor: string;
  leadTime: string;
  safetyStock: string;
  reorderLevel: string;
};

// A whole number typed in a field: null for empty, the number, or 'invalid'.
const readWhole = (text: string): number | null | 'invalid' => {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : 'invalid';
};

// The text of a list of up to three slots, padded with blanks.
const padSlots = (values: readonly string[]) =>
  Array.from({ length: MAX_OPTION_COUNT }, (_, index) => values[index] ?? '');

const attributeTextOf = (item: InventoryItemView | null): AttributeText => ({
  trackingMode: item?.trackingMode ?? 'quantity',
  names: padSlots(item?.optionNames ?? []),
  values: padSlots(item?.optionValues ?? []),
  purchaseName: item?.purchaseUnit?.name ?? '',
  purchaseFactor: item?.purchaseUnit ? String(item.purchaseUnit.factor) : '',
  leadTime:
    item?.leadTimeDays === null || !item ? '' : String(item.leadTimeDays),
  safetyStock: String(item?.safetyStock ?? 0),
  reorderLevel:
    item?.reorderLevel === null || !item ? '' : String(item.reorderLevel),
});

type ReadAttributes =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; failure: FormFailure };

// Reads the configuration text into the input the schemas take. A variant name with an
// empty value is kept so the schema can refuse it; an unnamed slot is dropped.
const readAttributes = (text: AttributeText): ReadAttributes => {
  const named = text.names
    .map((name, index) => ({
      name: name.trim(),
      value: text.values[index].trim(),
    }))
    .filter(slot => slot.name !== '');

  const purchaseName = text.purchaseName.trim();
  const factor = readWhole(text.purchaseFactor);
  if (purchaseName !== '' && (factor === null || factor === 'invalid'))
    return { ok: false, failure: 'factor' };

  const leadTimeDays = readWhole(text.leadTime);
  const reorderLevel = readWhole(text.reorderLevel);
  const safetyStock = readWhole(text.safetyStock) ?? 0;
  if (
    leadTimeDays === 'invalid' ||
    reorderLevel === 'invalid' ||
    safetyStock === 'invalid'
  )
    return { ok: false, failure: 'attribute' };

  return {
    ok: true,
    value: {
      trackingMode: text.trackingMode,
      optionNames: named.map(slot => slot.name),
      optionValues: named.map(slot => slot.value),
      purchaseUnit: purchaseName === '' ? null : { name: purchaseName, factor },
      leadTimeDays,
      safetyStock,
      reorderLevel,
    },
  };
};

// The text of the form, in the state the Admin typed. A price is typed as VND text
// (for example 150.000) and read back with `parseVnd`.
const priceText = (item: InventoryItemView | null) =>
  item?.sellingPrice === null || item === null
    ? ''
    : formatVndInput(String(item.sellingPrice));

// The price the Admin typed: null for an empty field, the amount, or 'invalid' when the
// text is not a whole-VND amount (never silently saved as "no price").
const readPrice = (text: string): number | null | 'invalid' => {
  if (text.trim() === '') return null;
  const amount = parseVnd(text);
  return amount === null ? 'invalid' : amount;
};

const failureOf = (path: string): FormFailure => {
  if (path === 'name' || path === 'unit') return 'missing';
  if (path === 'sellingPrice') return 'price';
  if (path === 'purchaseUnit') return 'factor';
  if (path === 'optionNames' || path === 'optionValues') return 'variant';
  if (path === 'code') return 'code';
  return 'attribute';
};

// The attribute fields that differ from the saved item, for an edit (Q-LOG-1: only
// the change is sent and logged).
const attributeChanges = (
  attributes: Record<string, unknown>,
  item: InventoryItemView,
) => {
  const saved: Record<string, unknown> = {
    trackingMode: item.trackingMode,
    optionNames: item.optionNames,
    optionValues: item.optionValues,
    purchaseUnit: item.purchaseUnit,
    leadTimeDays: item.leadTimeDays,
    safetyStock: item.safetyStock,
    reorderLevel: item.reorderLevel,
  };
  return Object.fromEntries(
    Object.entries(attributes).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key]),
    ),
  );
};

export const InventoryItemForm = ({
  item,
  categories,
  onCancel,
  onSaved,
}: InventoryItemFormProps) => {
  const t = useTranslations('Inventory');
  const nameId = useId();
  const unitId = useId();
  const categoryId = useId();
  const codeId = useId();
  const priceId = useId();
  const statusId = useId();
  const trackingId = useId();
  const variantNameId = useId();
  const variantValueId = useId();
  const purchaseNameId = useId();
  const factorId = useId();
  const leadTimeId = useId();
  const safetyId = useId();
  const reorderId = useId();
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [category, setCategory] = useState(item?.categoryName ?? '');
  const [code, setCode] = useState(item?.code ?? '');
  const [price, setPrice] = useState(priceText(item));
  const [status, setStatus] = useState<InventoryItemStatus>(
    item?.status === 'inactive' ? 'inactive' : 'active',
  );
  const [attributes, setAttributes] = useState<AttributeText>(() =>
    attributeTextOf(item),
  );
  const updateAttributes = (change: Partial<AttributeText>) =>
    setAttributes(current => ({ ...current, ...change }));
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const statusOptions = INVENTORY_EDIT_STATUSES.map(value => ({
    value,
    label: t(`status.${value}`),
  }));
  const trackingOptions = TRACKING_MODES.map(value => ({
    value,
    label: t(`dialog.tracking.${value}`),
  }));

  // A new item: the form's text goes through the create schema (an empty code and
  // category are allowed; the server fills the code). Returns false when nothing was
  // sent because a value is not valid.
  const saveNew = async (): Promise<boolean> => {
    const sellingPrice = readPrice(price);
    if (sellingPrice === 'invalid') {
      setFailure('price');
      return false;
    }
    const read = readAttributes(attributes);
    if (!read.ok) {
      setFailure(read.failure);
      return false;
    }
    const parsed = createInventoryItemInputSchema.safeParse({
      name,
      unit,
      category,
      code,
      sellingPrice,
      ...read.value,
    });
    if (!parsed.success) {
      setFailure(failureOf(String(parsed.error.issues[0].path[0])));
      return false;
    }
    await createInventoryItem(parsed.data);
    return true;
  };

  // An existing item: only the fields that changed are sent, so the change log records
  // just those. Returns false when nothing changed (the dialog then just closes).
  const saveChanges = async (): Promise<boolean> => {
    if (!item) return false;
    const sellingPrice = readPrice(price);
    if (sellingPrice === 'invalid') {
      setFailure('price');
      return false;
    }
    const changes = {
      ...(name.trim() !== item.name && { name: name.trim() }),
      ...(unit.trim() !== item.unit && { unit: unit.trim() }),
      ...(category.trim() !== (item.categoryName ?? '') && {
        category: category.trim(),
      }),
      ...(code.trim() !== item.code && { code: code.trim() }),
      ...(sellingPrice !== item.sellingPrice && { sellingPrice }),
      ...(item.status !== 'draft' && status !== item.status && { status }),
    };
    const read = readAttributes(attributes);
    if (!read.ok) {
      setFailure(read.failure);
      return false;
    }
    Object.assign(changes, attributeChanges(read.value, item));
    if (Object.keys(changes).length === 0) {
      onCancel();
      return false;
    }
    const parsed = updateInventoryItemInputSchema.safeParse(changes);
    if (!parsed.success) {
      setFailure(failureOf(String(parsed.error.issues[0].path[0])));
      return false;
    }
    await updateInventoryItem(item.id, parsed.data);
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    setIsSaving(true);
    try {
      const isSaved = item ? await saveChanges() : await saveNew();
      if (isSaved) onSaved();
    } catch (error) {
      setFailure(
        error instanceof HttpError && error.status === 409 ? 'taken' : 'failed',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const failureMessage: Record<FormFailure, string> = {
    missing: t('dialog.missing'),
    price: t('dialog.price'),
    code: t('dialog.codeInvalid'),
    taken: t('dialog.taken'),
    factor: t('dialog.factor'),
    variant: t('dialog.variant'),
    attribute: t('dialog.attribute'),
    failed: t('dialog.failed'),
  };
  const slots = Array.from({ length: MAX_OPTION_COUNT }, (_, index) => index);

  const categoryOptions = categories.map(option => (
    <option key={option.id} value={option.name} />
  ));

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <DialogTitle className="text-lg">
          {item ? t('dialog.editTitle') : t('dialog.addTitle')}
        </DialogTitle>
        <DialogDescription>{t('dialog.intro')}</DialogDescription>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={nameId} className="text-md font-medium">
          {t('dialog.name')}
        </label>
        <Input
          id={nameId}
          value={name}
          autoFocus
          onChange={event => setName(event.target.value)}
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.nameHint')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={unitId} className="text-md font-medium">
          {t('dialog.unit')}
        </label>
        <Input
          id={unitId}
          value={unit}
          onChange={event => setUnit(event.target.value)}
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.unitHint')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={categoryId} className="text-md font-medium">
          {t('dialog.category')}
        </label>
        <Input
          id={categoryId}
          list={`${categoryId}-list`}
          value={category}
          onChange={event => setCategory(event.target.value)}
        />
        <datalist id={`${categoryId}-list`}>{categoryOptions}</datalist>
        <Text as="span" size="xs" variant="muted">
          {t('dialog.categoryHint')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={codeId} className="text-md font-medium">
          {t('dialog.code')}
        </label>
        <Input
          id={codeId}
          value={code}
          onChange={event => setCode(event.target.value)}
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.codeHint')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={priceId} className="text-md font-medium">
          {t('dialog.sellingPrice')}
        </label>
        <Input
          id={priceId}
          inputMode="numeric"
          value={price}
          onChange={event => setPrice(formatVndInput(event.target.value))}
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.sellingPriceHint')}
        </Text>
      </div>

      {item && item.status !== 'draft' && (
        <div className="flex flex-col gap-sm">
          <label htmlFor={statusId} className="text-md font-medium">
            {t('dialog.status')}
          </label>
          <Select
            id={statusId}
            aria-label={t('dialog.status')}
            value={status}
            onChange={value => setStatus(value as InventoryItemStatus)}
            options={statusOptions}
            className="w-full"
          />
        </div>
      )}

      <div className="flex flex-col gap-sm">
        <Text as="span" size="md" className="font-bold">
          {t('dialog.configTitle')}
        </Text>
        <Text as="span" size="xs" variant="muted">
          {t('dialog.configIntro')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <label htmlFor={trackingId} className="text-md font-medium">
          {t('dialog.trackingMode')}
        </label>
        <Select
          id={trackingId}
          aria-label={t('dialog.trackingMode')}
          value={attributes.trackingMode}
          onChange={value =>
            updateAttributes({ trackingMode: value as TrackingMode })
          }
          options={trackingOptions}
          className="w-full"
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.trackingModeHint')}
        </Text>
      </div>

      {slots.map(index => (
        <div
          key={index}
          className="grid gap-sm md:grid-cols-2 md:grid-rows-[auto_auto_auto]"
        >
          <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
            <label
              htmlFor={`${variantNameId}-${index}`}
              className="text-md font-medium"
            >
              {t('dialog.variantName', { index: index + 1 })}
            </label>
            <Input
              id={`${variantNameId}-${index}`}
              value={attributes.names[index]}
              onChange={event => {
                const names = [...attributes.names];
                names[index] = event.target.value;
                updateAttributes({ names });
              }}
            />
            <Text as="span" size="xs" variant="muted">
              {t('dialog.variantNameHint')}
            </Text>
          </div>
          <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
            <label
              htmlFor={`${variantValueId}-${index}`}
              className="text-md font-medium"
            >
              {t('dialog.variantValue', { index: index + 1 })}
            </label>
            <Input
              id={`${variantValueId}-${index}`}
              value={attributes.values[index]}
              onChange={event => {
                const values = [...attributes.values];
                values[index] = event.target.value;
                updateAttributes({ values });
              }}
            />
            <Text as="span" size="xs" variant="muted">
              {t('dialog.variantValueHint')}
            </Text>
          </div>
        </div>
      ))}

      <div className="grid gap-sm md:grid-cols-2 md:grid-rows-[auto_auto_auto]">
        <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
          <label htmlFor={purchaseNameId} className="text-md font-medium">
            {t('dialog.purchaseUnit')}
          </label>
          <Input
            id={purchaseNameId}
            value={attributes.purchaseName}
            onChange={event =>
              updateAttributes({ purchaseName: event.target.value })
            }
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.purchaseUnitHint')}
          </Text>
        </div>
        <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
          <label htmlFor={factorId} className="text-md font-medium">
            {t('dialog.conversionFactor')}
          </label>
          <Input
            id={factorId}
            inputMode="numeric"
            value={attributes.purchaseFactor}
            onChange={event =>
              updateAttributes({ purchaseFactor: event.target.value })
            }
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.conversionFactorHint')}
          </Text>
        </div>
      </div>

      <div className="grid gap-sm md:grid-cols-3 md:grid-rows-[auto_auto_auto]">
        <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
          <label htmlFor={leadTimeId} className="text-md font-medium">
            {t('dialog.leadTime')}
          </label>
          <Input
            id={leadTimeId}
            inputMode="numeric"
            value={attributes.leadTime}
            onChange={event =>
              updateAttributes({ leadTime: event.target.value })
            }
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.leadTimeHint')}
          </Text>
        </div>
        <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
          <label htmlFor={safetyId} className="text-md font-medium">
            {t('dialog.safetyStock')}
          </label>
          <Input
            id={safetyId}
            inputMode="numeric"
            value={attributes.safetyStock}
            onChange={event =>
              updateAttributes({ safetyStock: event.target.value })
            }
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.safetyStockHint')}
          </Text>
        </div>
        <div className="flex flex-col gap-sm md:row-span-3 md:grid md:grid-rows-subgrid">
          <label htmlFor={reorderId} className="text-md font-medium">
            {t('dialog.reorderLevel')}
          </label>
          <Input
            id={reorderId}
            inputMode="numeric"
            value={attributes.reorderLevel}
            onChange={event =>
              updateAttributes({ reorderLevel: event.target.value })
            }
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.reorderLevelHint')}
          </Text>
        </div>
      </div>

      {failure && (
        <Text variant="error" size="sm" role="alert">
          {failureMessage[failure]}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="ghost" onClick={onCancel}>
          {t('dialog.cancel')}
        </Button>
        <Button
          type="submit"
          isLoading={isSaving}
          loadingLabel={t('dialog.saving')}
        >
          {item ? t('dialog.save') : t('dialog.addSubmit')}
        </Button>
      </div>
    </form>
  );
};
