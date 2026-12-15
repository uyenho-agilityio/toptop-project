'use client';

import { useTranslations } from 'next-intl';
import {
  Fragment,
  useCallback,
  useId,
  useState,
  type ChangeEvent,
  type SyntheticEvent,
} from 'react';
import { Button, Heading, Input, Text, Textarea } from '@/components/commons';
import { usePurchaseReceive } from '@/hooks';
import { receiveRecordInputSchema } from '@/schemas';
import type { PurchaseRecordView } from '@/types';
import { parseSerialList, parseSerialRange } from '@/utils';

type ReceiveRecordFormProps = {
  record: PurchaseRecordView;
  onCancel: () => void;
  onSaved: (record: PurchaseRecordView) => void;
};

// One line of the form: what arrived, and the lot fields for a lot item.
type LineDraft = {
  lineId: string;
  itemCode: string;
  quantity: number;
  isLot: boolean;
  isSerial: boolean;
  arrived: string;
  lotCode: string;
  expiryDate: string;
  serialText: string;
  rangeFirst: string;
  rangeLast: string;
};

// The text under the form: the Admin fixes the input and confirms again.
type FormFailure = 'invalid' | 'serial' | null;

// The serials typed for one line: the pasted list plus the range, when both ends are given.
// Null when the text cannot be read (a range that is not digits, or of another length).
const serialsOf = (line: LineDraft): string[] | null => {
  if (!line.isSerial) return [];
  try {
    const listed = parseSerialList(line.serialText).serials;
    const hasRange =
      line.rangeFirst.trim() !== '' && line.rangeLast.trim() !== '';
    const ranged = hasRange
      ? parseSerialRange(line.rangeFirst.trim(), line.rangeLast.trim())
      : [];
    return [...listed, ...ranged];
  } catch {
    return null;
  }
};

// The field name carries the line id: "arrived:<lineId>", "lotCode:<lineId>", "expiry:<lineId>".
const splitFieldName = (name: string) => {
  const [field, lineId] = name.split(':');
  return { field, lineId };
};

// The "Received" step of a purchase record (T-79, Q-PUR-1). The Admin corrects each quantity
// to what arrived and confirms. Nothing is sent before the Admin confirms.
export const ReceiveRecordForm = ({
  record,
  onCancel,
  onSaved,
}: ReceiveRecordFormProps) => {
  const t = useTranslations('PurchaseRecords');
  const idPrefix = useId();
  const { receiveRecord, isSaving, isFailed } = usePurchaseReceive();

  const [lines, setLines] = useState<LineDraft[]>(() =>
    record.lines.map(line => ({
      lineId: line.lineId,
      itemCode: line.itemCode,
      quantity: line.quantity,
      isLot: line.trackingMode === 'lot',
      isSerial: line.trackingMode === 'serial',
      arrived: String(line.quantity),
      lotCode: '',
      expiryDate: '',
      serialText: '',
      rangeFirst: '',
      rangeLast: '',
    })),
  );
  const [failure, setFailure] = useState<FormFailure>(null);

  const recordId = record.id;

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { field, lineId } = splitFieldName(event.target.name);
      const value = event.target.value;
      setLines(current =>
        current.map(line => {
          if (line.lineId !== lineId) return line;
          if (field === 'arrived') return { ...line, arrived: value };
          if (field === 'lotCode') return { ...line, lotCode: value };
          if (field === 'serials') return { ...line, serialText: value };
          if (field === 'rangeFirst') return { ...line, rangeFirst: value };
          if (field === 'rangeLast') return { ...line, rangeLast: value };
          return { ...line, expiryDate: value };
        }),
      );
    },
    [],
  );

  const handleSubmit = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      setFailure(null);

      const serialLists = lines.map(serialsOf);
      if (serialLists.some(serials => serials === null)) {
        setFailure('serial');
        return;
      }

      const parsed = receiveRecordInputSchema.safeParse({
        lines: lines.map((line, index) => ({
          lineId: line.lineId,
          receivedQuantity: /^\d+$/.test(line.arrived)
            ? Number(line.arrived)
            : Number.NaN,
          lotCode: line.lotCode.trim() === '' ? null : line.lotCode.trim(),
          expiryDate: line.expiryDate === '' ? null : line.expiryDate,
          serials: serialLists[index] ?? [],
        })),
      });
      if (!parsed.success) {
        setFailure('invalid');
        return;
      }
      const saved = await receiveRecord(recordId, parsed.data);
      if (saved) onSaved(saved);
    },
    [lines, recordId, receiveRecord, onSaved],
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <Heading level={3}>{t('receive.title')}</Heading>
        <Text size="sm" variant="muted">
          {t('receive.intro')}
        </Text>
      </div>

      <div className="flex flex-col gap-md">
        <div className="hidden gap-md md:grid md:grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr]">
          <Text size="sm" variant="muted">
            {t('receive.item')}
          </Text>
          <Text size="sm" variant="muted">
            {t('receive.arrivedHeader')}
          </Text>
          <Text size="sm" variant="muted">
            {t('receive.lotCode')}
          </Text>
          <Text size="sm" variant="muted">
            {t('receive.expiry')}
          </Text>
        </div>

        {lines.map((line, index) => {
          const arrivedId = `${idPrefix}-arrived-${index}`;
          const lotId = `${idPrefix}-lot-${index}`;
          const expiryId = `${idPrefix}-expiry-${index}`;
          const serialId = `${idPrefix}-serials-${index}`;
          const rangeFirstId = `${idPrefix}-range-first-${index}`;
          const rangeLastId = `${idPrefix}-range-last-${index}`;
          const serialCount = serialsOf(line)?.length ?? 0;
          return (
            <Fragment key={line.lineId}>
              <div className="grid grid-cols-1 gap-sm md:grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr] md:items-center md:gap-md">
                <div className="flex flex-col">
                  <Text className="font-medium">{line.itemCode}</Text>
                  <Text size="sm" variant="muted">
                    {t('receive.ordered', { quantity: line.quantity })}
                  </Text>
                </div>

                <div className="flex flex-col gap-xs">
                  <label htmlFor={arrivedId} className="text-sm md:hidden">
                    {t('receive.arrivedHeader')}
                  </label>
                  <Input
                    id={arrivedId}
                    name={`arrived:${line.lineId}`}
                    aria-label={t('receive.arrivedFor', {
                      code: line.itemCode,
                    })}
                    inputMode="numeric"
                    value={line.arrived}
                    onChange={handleChange}
                  />
                </div>

                {line.isLot ? (
                  <>
                    <div className="flex flex-col gap-xs">
                      <label htmlFor={lotId} className="text-sm md:hidden">
                        {t('receive.lotCode')}
                      </label>
                      <Input
                        id={lotId}
                        name={`lotCode:${line.lineId}`}
                        aria-label={t('receive.lotCode')}
                        placeholder={t('receive.lotPlaceholder')}
                        value={line.lotCode}
                        onChange={handleChange}
                      />
                    </div>

                    <div className="flex flex-col gap-xs">
                      <label htmlFor={expiryId} className="text-sm md:hidden">
                        {t('receive.expiry')}
                      </label>
                      <Input
                        id={expiryId}
                        name={`expiry:${line.lineId}`}
                        aria-label={t('receive.expiry')}
                        type="date"
                        value={line.expiryDate}
                        onChange={handleChange}
                      />
                    </div>
                  </>
                ) : (
                  <div className="hidden md:col-span-2 md:block" />
                )}
              </div>
              {line.isSerial && (
                <div className="flex flex-col gap-sm md:pl-md">
                  <label htmlFor={serialId} className="text-sm">
                    {t('receive.serialsLabel')}
                  </label>
                  <Textarea
                    id={serialId}
                    name={`serials:${line.lineId}`}
                    aria-label={t('receive.serialsLabel')}
                    placeholder={t('receive.serialsPlaceholder')}
                    rows={3}
                    value={line.serialText}
                    onChange={handleChange}
                  />
                  <div className="grid grid-cols-1 gap-sm md:grid-cols-2">
                    <Input
                      id={rangeFirstId}
                      name={`rangeFirst:${line.lineId}`}
                      aria-label={t('receive.rangeFirst')}
                      placeholder={t('receive.rangeFirst')}
                      inputMode="numeric"
                      value={line.rangeFirst}
                      onChange={handleChange}
                    />
                    <Input
                      id={rangeLastId}
                      name={`rangeLast:${line.lineId}`}
                      aria-label={t('receive.rangeLast')}
                      placeholder={t('receive.rangeLast')}
                      inputMode="numeric"
                      value={line.rangeLast}
                      onChange={handleChange}
                    />
                  </div>
                  <Text size="sm" variant="muted">
                    {t('receive.serialCount', {
                      count: serialCount,
                      quantity: line.arrived,
                    })}
                  </Text>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>

      {failure === 'invalid' && (
        <Text variant="error" size="sm" role="alert">
          {t('receive.invalid')}
        </Text>
      )}
      {failure === 'serial' && (
        <Text variant="error" size="sm" role="alert">
          {t('receive.serialInvalid')}
        </Text>
      )}
      {isFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('receive.failed')}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="ghost" onClick={onCancel}>
          {t('receive.back')}
        </Button>
        <Button type="submit" disabled={isSaving}>
          {t('receive.save')}
        </Button>
      </div>
    </form>
  );
};
