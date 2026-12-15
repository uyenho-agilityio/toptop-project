'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useId, useState, type ChangeEvent } from 'react';
import { Button, Text, Textarea } from '@/components/commons';
import { SERIAL_MAX_LENGTH, SERIAL_PATTERN } from '@/constants';
import type { WaitingSerialLine } from '@/services';
import { parseSerialList } from '@/utils';

type WaitingSerialRowProps = {
  line: WaitingSerialLine;
  isSaving: boolean;
  onAssign: (
    orderLineId: string,
    skuId: string,
    serials: string[],
  ) => Promise<boolean>;
};

// One order line of the waiting list: the packing step pastes its serials. Between one and the
// units missing, no repeats, each a valid serial (Q-TRK-5).
export const WaitingSerialRow = ({
  line,
  isSaving,
  onAssign,
}: WaitingSerialRowProps) => {
  const t = useTranslations('WaitingSerials');
  const textId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');

  const parsed = parseSerialList(text);
  const isValid =
    parsed.serials.length >= 1 &&
    parsed.serials.length <= line.unassigned &&
    parsed.repeated.length === 0 &&
    parsed.serials.every(
      serial =>
        serial.length <= SERIAL_MAX_LENGTH && SERIAL_PATTERN.test(serial),
    );

  const handleToggle = useCallback(() => setIsOpen(current => !current), []);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => setText(event.target.value),
    [],
  );

  const handleSave = useCallback(async () => {
    if (!isValid) return;
    const saved = await onAssign(line.orderLineId, line.skuId, parsed.serials);
    if (saved) {
      setText('');
      setIsOpen(false);
    }
  }, [isValid, line.orderLineId, line.skuId, onAssign, parsed.serials]);

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <Text>{line.orderNumber}</Text>
          <Text size="sm" variant="muted">
            {line.productName} · {line.skuCode}
          </Text>
        </div>
        <div className="flex items-center gap-3">
          <Text size="sm">{t('missing', { count: line.unassigned })}</Text>
          <Button variant="secondary" onClick={handleToggle}>
            {t('assign')}
          </Button>
        </div>
      </div>

      {isOpen && (
        <div className="flex flex-col gap-2">
          <label htmlFor={textId}>
            <Text as="span" size="sm">
              {t('serialsLabel')}
            </Text>
          </label>
          <Textarea id={textId} rows={3} value={text} onChange={handleChange} />
          <Text size="sm" variant="muted">
            {t('entered', {
              count: parsed.serials.length,
              max: line.unassigned,
            })}
          </Text>
          {!isValid && text.trim() !== '' && (
            <Text size="sm" variant="error">
              {t('invalid', { max: line.unassigned })}
            </Text>
          )}
          <div className="flex justify-end">
            <Button disabled={!isValid || isSaving} onClick={handleSave}>
              {t('save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
