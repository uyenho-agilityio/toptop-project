'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Select, Text } from '@/components/commons';
import { DialogDescription, DialogTitle } from '@/components/ui';
import { INVENTORY_EDIT_STATUSES, type InventoryItemStatus } from '@/constants';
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
type FormFailure = 'missing' | 'price' | 'code' | 'taken' | 'failed';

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
  return 'code';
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
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [category, setCategory] = useState(item?.categoryName ?? '');
  const [code, setCode] = useState(item?.code ?? '');
  const [price, setPrice] = useState(priceText(item));
  const [status, setStatus] = useState<InventoryItemStatus>(
    item?.status === 'inactive' ? 'inactive' : 'active',
  );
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
    const parsed = createInventoryItemInputSchema.safeParse({
      name,
      unit,
      category,
      code,
      sellingPrice,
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
    failed: t('dialog.failed'),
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
