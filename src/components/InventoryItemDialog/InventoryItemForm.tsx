'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { DialogDescription, DialogTitle } from '@/components/ui';
import {
  INVENTORY_EDIT_STATUSES,
  MAX_OPTION_COUNT,
  OPTION_NAMES_IN_USE_REASON,
  SERIAL_STOCK_BLOCKED_REASON,
  SPLIT_STOCK_FIRST_REASON,
  type InventoryItemStatus,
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
import { AttributesDialog, type AttributeText } from './AttributesDialog';

type InventoryItemFormProps = {
  item: InventoryItemView | null;
  categories: readonly InventoryCategoryOption[];
  onCancel: () => void;
  onSaved: () => void;
};

// Why a save did not happen; each one has its own sentence on screen.
type FormFailure =
  | 'linked'
  | 'missing'
  | 'price'
  | 'code'
  | 'taken'
  | 'factor'
  | 'variant'
  | 'optionNames'
  | 'attribute'
  | 'splitFirst'
  | 'serialBlocked'
  | 'failed';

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

// The reason the server gives when a platform link uses the item being deactivated (Q9).
const ITEM_IN_LINK_REASON = 'item-in-link';

// The failure to show for a save that the server refused. A 409 is a taken SKU code,
// unless the server names the variant-name conflict as the reason.
const failureOfError = (error: unknown): FormFailure => {
  if (!(error instanceof HttpError)) return 'failed';
  if (error.status !== 409) return 'failed';
  const reason = (error.body as { reason?: string } | undefined)?.reason;
  if (reason === ITEM_IN_LINK_REASON) return 'linked';
  if (reason === SPLIT_STOCK_FIRST_REASON) return 'splitFirst';
  if (reason === SERIAL_STOCK_BLOCKED_REASON) return 'serialBlocked';
  return reason === OPTION_NAMES_IN_USE_REASON ? 'optionNames' : 'taken';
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
  const purchaseNameId = useId();
  const factorId = useId();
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
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const updateAttributes = (change: Partial<AttributeText>) =>
    setAttributes(current => ({ ...current, ...change }));
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const statusOptions = INVENTORY_EDIT_STATUSES.map(value => ({
    value,
    label: t(`status.${value}`),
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
  const saveChanges = async (confirmLinked: boolean): Promise<boolean> => {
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
    await updateInventoryItem(item.id, parsed.data, {
      confirmLinkedDeactivation: confirmLinked,
    });
    return true;
  };

  // One save, with or without the Admin's confirmation of a deactivation a link uses (Q9).
  const runSave = async (confirmLinked: boolean) => {
    setFailure(null);
    setIsSaving(true);
    try {
      const isSaved = item ? await saveChanges(confirmLinked) : await saveNew();
      if (isSaved) onSaved();
    } catch (error) {
      setFailure(failureOfError(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return runSave(false);
  };

  const handleConfirmLinked = () => runSave(true);

  const failureMessage: Record<FormFailure, string> = {
    missing: t('dialog.missing'),
    price: t('dialog.price'),
    code: t('dialog.codeInvalid'),
    taken: t('dialog.taken'),
    factor: t('dialog.factor'),
    variant: t('dialog.variant'),
    optionNames: t('dialog.optionNames'),
    attribute: t('dialog.attribute'),
    splitFirst: t('dialog.splitFirst'),
    serialBlocked: t('dialog.serialBlocked'),
    failed: t('dialog.failed'),
    linked: t('dialog.linkedWarning'),
  };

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
        <div className="flex items-center gap-xs">
          <label htmlFor={nameId} className="text-md font-medium">
            {t('dialog.name')}
          </label>
          <span aria-hidden="true" className="text-md font-medium text-error">
            *
          </span>
        </div>
        <Input
          id={nameId}
          aria-required
          value={name}
          autoFocus
          onChange={event => setName(event.target.value)}
        />
        <Text as="span" size="xs" variant="muted">
          {t('dialog.nameHint')}
        </Text>
      </div>

      <div className="flex flex-col gap-sm">
        <div className="flex items-center gap-xs">
          <label htmlFor={unitId} className="text-md font-medium">
            {t('dialog.unit')}
          </label>
          <span aria-hidden="true" className="text-md font-medium text-error">
            *
          </span>
        </div>
        <Input
          id={unitId}
          aria-required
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

      <div className="flex flex-col gap-sm">
        <Button
          variant="secondary"
          fill="outline"
          onClick={() => setIsConfigOpen(true)}
        >
          {t('dialog.configure')}
        </Button>
        <Text as="span" size="xs" variant="muted">
          {t('dialog.configSummary', {
            mode: t(`dialog.tracking.${attributes.trackingMode}`),
            variants: attributes.names.filter(name => name.trim() !== '')
              .length,
          })}
        </Text>
      </div>

      <AttributesDialog
        isOpen={isConfigOpen}
        attributes={attributes}
        onChange={updateAttributes}
        onOpenChange={setIsConfigOpen}
        skuId={item?.id ?? null}
        stockOnHand={item?.stock ?? null}
      />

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

      {failure && (
        <Text variant="error" size="sm" role="alert">
          {failureMessage[failure]}
        </Text>
      )}

      {failure === 'linked' && (
        <Button variant="secondary" onClick={handleConfirmLinked}>
          {t('dialog.deactivateAnyway')}
        </Button>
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
