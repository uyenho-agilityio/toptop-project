'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import type { ClaimRow, Locale } from '@/types';
import { buildClaimMessage, formatMoney } from '@/utils';
import { translateClaimMessage } from './claim-message-text';

type ClaimCopyDialogProps = {
  row: ClaimRow;
  onClose: () => void;
};

// The claim message for one order (T-143, Q-CLM-7). Three checks must be ticked before the copy
// button works. Copy writes to the clipboard only; nothing is sent to TikTok Shop.
export const ClaimCopyDialog = ({ row, onClose }: ClaimCopyDialogProps) => {
  const tCopy = useTranslations('ClaimCopy');
  const locale = useLocale() as Locale;
  const [checks, setChecks] = useState([false, false, false]);
  const [copied, setCopied] = useState(false);

  const message = buildClaimMessage(
    row.kind,
    {
      orderId: row.platformOrderId,
      shopName: row.shopName,
      // The date is left out when the start is the order time: it is not the return date (Q-CLM-7).
      date: row.startFromOrderTime
        ? null
        : new Date(row.startAt).toLocaleDateString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
          }),
      value: formatMoney(row.value, locale),
      reason: row.reason,
      netShippingLoss: null,
    },
    translateClaimMessage,
  );
  const allChecked = checks.every(Boolean);

  const toggle = (index: number) =>
    setChecks(current =>
      current.map((value, position) => (position === index ? !value : value)),
    );

  const copy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
  };

  const labels = [
    tCopy('checkOrderId'),
    tCopy('checkValueDate'),
    tCopy('checkReason'),
  ];

  return (
    <Card>
      <Heading level={3}>{tCopy('title')}</Heading>
      <Text>{tCopy('copyOnly')}</Text>
      <pre className="whitespace-pre-wrap text-sm">{message}</pre>
      {labels.map((label, index) => (
        <label key={label} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={checks[index]}
            onChange={() => toggle(index)}
          />
          {label}
        </label>
      ))}
      <div className="flex gap-2">
        <Button type="button" disabled={!allChecked} onClick={copy}>
          {tCopy('copy')}
        </Button>
        <Button type="button" variant="secondary" onClick={onClose}>
          {tCopy('close')}
        </Button>
      </div>
      {copied && <Text>{tCopy('copied')}</Text>}
    </Card>
  );
};
