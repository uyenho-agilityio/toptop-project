'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  Button,
  Input,
  Select,
  Text,
  type SelectOption,
} from '@/components/commons';
import {
  DialogDescription,
  DialogTitle,
  Dialog,
  DialogContent,
} from '@/components/ui';
import {
  MANUAL_MOVEMENT_TYPES,
  STOCK_MOVEMENT_REASONS,
  type ManualMovementType,
  type StockMovementReason,
} from '@/constants';
import { manualMovementInputSchema } from '@/schemas';
import { HttpError, listLots, postStockMovement } from '@/services';
import type { StockLotView } from '@/types';

type StockEntryDialogProps = {
  isOpen: boolean;
  skuId: string;
  /** The product is tracked by lot: a receipt asks for its lot (T-67). */
  isLotTracked?: boolean;
  /** Whether the item's stock has been counted; until then the dialog starts at the count (T-68). */
  isCounted?: boolean;
  /** The movement the form opens at, such as an adjustment; by default it follows isCounted. */
  initialMovement?: ManualMovementType;
  onOpenChange: (isOpen: boolean) => void;
  /** Called after a save, so the list and the history reload from the server. */
  onSaved: () => void;
};

type Direction = 'increase' | 'decrease';
type FieldErrors = Partial<
  Record<
    | 'quantity'
    | 'unitCost'
    | 'reasonCode'
    | 'note'
    | 'effectiveDate'
    | 'lot'
    | 'lotChoice'
    | 'lotManufacturedOn',
    string
  >
>;

// The day a movement takes effect by default: today, in local time (design Q11).
const localToday = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// The sign of a movement: a receipt adds, damage and other issue take away, and an
// adjustment follows the direction the Admin picks. A count sends the counted figure.
const signedQuantity = (
  movementType: ManualMovementType,
  quantity: number,
  direction: Direction,
) => {
  if (movementType === 'receipt') return quantity;
  if (movementType === 'adjustment')
    return direction === 'increase' ? quantity : -quantity;
  if (movementType === 'count') return quantity;
  return -quantity;
};

// Enter stock for one item (T-72, spec m3-inventory Q-STK-7, design Q2, Q6). The form is
// mounted only while the dialog is open, so each opening starts empty.
export const StockEntryDialog = ({
  isOpen,
  skuId,
  isLotTracked = false,
  isCounted = true,
  initialMovement,
  onOpenChange,
  onSaved,
}: StockEntryDialogProps) => {
  const t = useTranslations('StockEntry');
  const ids = useId();

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('close')}>
        {isOpen && (
          <StockEntryForm
            ids={ids}
            skuId={skuId}
            isLotTracked={isLotTracked}
            isCounted={isCounted}
            initialMovement={initialMovement}
            onCancel={() => onOpenChange(false)}
            onSaved={() => {
              onSaved();
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

type StockEntryFormProps = {
  ids: string;
  skuId: string;
  isLotTracked: boolean;
  isCounted: boolean;
  initialMovement?: ManualMovementType;
  onCancel: () => void;
  onSaved: () => void;
};

const StockEntryForm = ({
  ids,
  skuId,
  isLotTracked,
  isCounted,
  initialMovement,
  onCancel,
  onSaved,
}: StockEntryFormProps) => {
  const t = useTranslations('StockEntry');
  // An item with no stock counted yet starts at the count, which records its opening stock.
  const [movementType, setMovementType] = useState<ManualMovementType>(
    initialMovement ?? (isCounted ? 'receipt' : 'count'),
  );
  const [lots, setLots] = useState<StockLotView[]>([]);
  // The lot a count or adjustment changes: an existing lot id, "new" for a count that enters
  // a lot not yet listed, or '' until the Admin picks one.
  const [lotChoice, setLotChoice] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [unitCostText, setUnitCostText] = useState('');
  const [direction, setDirection] = useState<Direction>('increase');
  const [reasonCode, setReasonCode] = useState<StockMovementReason | ''>('');
  const [note, setNote] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(localToday());
  const [lotCode, setLotCode] = useState('');
  const [lotExpiresOn, setLotExpiresOn] = useState('');
  const [lotManufacturedOn, setLotManufacturedOn] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isCount = movementType === 'count';
  const isLotCorrection =
    isLotTracked && (isCount || movementType === 'adjustment');
  const isNewLot = isLotTracked && isCount && lotChoice === 'new';
  const typeOptions: SelectOption[] = MANUAL_MOVEMENT_TYPES.map(type => ({
    value: type,
    label: t(`types.${type}`),
  }));
  const reasonOptions: SelectOption[] = STOCK_MOVEMENT_REASONS.map(reason => ({
    value: reason,
    label: t(`reasons.${reason}`),
  }));

  useEffect(() => {
    if (!isLotCorrection) return;
    let isActive = true;
    listLots(skuId)
      .then(next => {
        if (isActive) setLots(next);
      })
      .catch(() => {
        if (isActive) setLots([]);
      });
    return () => {
      isActive = false;
    };
  }, [isLotCorrection, skuId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError(null);
    const quantity = Number(quantityText);
    const parsed = manualMovementInputSchema.safeParse({
      skuId,
      movementType,
      quantity:
        quantityText.trim() === ''
          ? Number.NaN
          : signedQuantity(movementType, quantity, direction),
      reasonCode: reasonCode || undefined,
      note: note.trim() || undefined,
      effectiveDate,
      // A receipt always carries its unit cost (T-27): blank is sent missing, so the rule asks.
      ...(movementType === 'receipt' && {
        unitCost: unitCostText.trim() === '' ? undefined : Number(unitCostText),
      }),
      ...((movementType === 'receipt' || isNewLot) &&
        isLotTracked && {
          lot: {
            lotCode: lotCode.trim() || undefined,
            expiresOn: lotExpiresOn,
            manufacturedOn: lotManufacturedOn || undefined,
          },
        }),
      ...(isLotCorrection &&
        lotChoice !== '' &&
        !isNewLot && { lotId: lotChoice }),
    });
    if (isLotCorrection && lotChoice === '') {
      setErrors({ lotChoice: t('errors.lotChoice') });
      return;
    }
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field =
          issue.path[0] === 'lot' && issue.path[1] === 'manufacturedOn'
            ? 'lotManufacturedOn'
            : issue.path[0] === 'lotId'
              ? 'lotChoice'
              : (String(issue.path[0]) as keyof FieldErrors);
        next[field] =
          field === 'unitCost' && unitCostText.trim() === ''
            ? t('errors.unitCostRequired')
            : t(`errors.${field}`);
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setIsSaving(true);
    try {
      await postStockMovement(parsed.data);
      onSaved();
    } catch (error) {
      const message =
        error instanceof HttpError &&
        typeof (error.body as { error?: unknown })?.error === 'string'
          ? String((error.body as { error: string }).error)
          : t('errors.save');
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-md" onSubmit={handleSubmit} noValidate>
      <DialogTitle className="text-lg">{t('title')}</DialogTitle>
      <DialogDescription asChild>
        <Text variant="muted" size="sm">
          {t('description')}
        </Text>
      </DialogDescription>

      <div className="flex flex-col gap-xs">
        <label htmlFor={`${ids}-type`} className="text-sm font-medium">
          {t('movement')}
        </label>
        <Select
          id={`${ids}-type`}
          aria-label={t('movement')}
          value={movementType}
          options={typeOptions}
          onChange={value => {
            setMovementType(value as ManualMovementType);
            setLotChoice('');
          }}
        />
      </div>

      {isLotCorrection && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-lot`} className="text-sm font-medium">
            {t('lot')}
          </label>
          <Select
            id={`${ids}-lot`}
            aria-label={t('lot')}
            value={lotChoice}
            options={[
              ...(isCount ? [{ value: 'new', label: t('newLot') }] : []),
              ...lots.map(lot => ({ value: lot.id, label: lot.lotCode })),
            ]}
            onChange={value => setLotChoice(value)}
          />
          {errors.lotChoice && (
            <Text variant="error" size="sm">
              {errors.lotChoice}
            </Text>
          )}
        </div>
      )}

      <div className="flex flex-col gap-xs">
        <label htmlFor={`${ids}-quantity`} className="text-sm font-medium">
          {isCount ? t('countedQuantity') : t('quantity')}
        </label>
        <Input
          id={`${ids}-quantity`}
          type="number"
          inputMode="numeric"
          min={isCount ? 0 : 1}
          step={1}
          value={quantityText}
          onChange={event => setQuantityText(event.target.value)}
          aria-invalid={Boolean(errors.quantity)}
        />
        {errors.quantity && (
          <Text variant="error" size="sm">
            {errors.quantity}
          </Text>
        )}
      </div>

      {movementType === 'receipt' && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-unit-cost`} className="text-sm font-medium">
            {t('unitCost')}
          </label>
          <Input
            id={`${ids}-unit-cost`}
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={unitCostText}
            onChange={event => setUnitCostText(event.target.value)}
            aria-invalid={Boolean(errors.unitCost)}
          />
          {errors.unitCost && (
            <Text variant="error" size="sm">
              {errors.unitCost}
            </Text>
          )}
        </div>
      )}

      {movementType === 'adjustment' && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-direction`} className="text-sm font-medium">
            {t('direction')}
          </label>
          <Select
            id={`${ids}-direction`}
            aria-label={t('direction')}
            value={direction}
            options={[
              { value: 'increase', label: t('increase') },
              { value: 'decrease', label: t('decrease') },
            ]}
            onChange={value => setDirection(value as Direction)}
          />
        </div>
      )}

      {!isCount && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-reason`} className="text-sm font-medium">
            {t('reason')}
          </label>
          <Select
            id={`${ids}-reason`}
            aria-label={t('reason')}
            value={reasonCode}
            options={reasonOptions}
            onChange={value => setReasonCode(value as StockMovementReason)}
          />
          {errors.reasonCode && (
            <Text variant="error" size="sm">
              {errors.reasonCode}
            </Text>
          )}
        </div>
      )}

      {!isCount && reasonCode === 'other' && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-note`} className="text-sm font-medium">
            {t('note')}
          </label>
          <Input
            id={`${ids}-note`}
            value={note}
            onChange={event => setNote(event.target.value)}
            aria-invalid={Boolean(errors.note)}
          />
          {errors.note && (
            <Text variant="error" size="sm">
              {errors.note}
            </Text>
          )}
        </div>
      )}

      <div className="flex flex-col gap-xs">
        <label htmlFor={`${ids}-date`} className="text-sm font-medium">
          {t('date')}
        </label>
        <Input
          id={`${ids}-date`}
          type="date"
          value={effectiveDate}
          onChange={event => setEffectiveDate(event.target.value)}
          aria-invalid={Boolean(errors.effectiveDate)}
        />
        {errors.effectiveDate && (
          <Text variant="error" size="sm">
            {errors.effectiveDate}
          </Text>
        )}
      </div>

      {saveError && (
        <Text variant="error" size="sm" role="alert">
          {saveError}
        </Text>
      )}

      {isLotTracked && (movementType === 'receipt' || isNewLot) && (
        <div className="flex flex-col gap-xs">
          <label htmlFor={`${ids}-lot-code`} className="text-sm font-medium">
            {t('lotCode')}
          </label>
          <Input
            id={`${ids}-lot-code`}
            value={lotCode}
            onChange={event => setLotCode(event.target.value)}
          />
          <label htmlFor={`${ids}-lot-expiry`} className="text-sm font-medium">
            {t('expiresOn')}
          </label>
          <Input
            id={`${ids}-lot-expiry`}
            type="date"
            value={lotExpiresOn}
            aria-invalid={Boolean(errors.lot)}
            onChange={event => setLotExpiresOn(event.target.value)}
          />
          <label
            htmlFor={`${ids}-lot-manufactured`}
            className="text-sm font-medium"
          >
            {t('manufacturedOn')}
          </label>
          <Input
            id={`${ids}-lot-manufactured`}
            type="date"
            value={lotManufacturedOn}
            aria-invalid={Boolean(errors.lotManufacturedOn)}
            onChange={event => setLotManufacturedOn(event.target.value)}
          />
          {(errors.lot || errors.lotManufacturedOn) && (
            <Text variant="error" size="sm">
              {errors.lot ?? errors.lotManufacturedOn}
            </Text>
          )}
        </div>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" isLoading={isSaving} loadingLabel={t('saving')}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
};
