'use client';

import { useCallback, useState } from 'react';
import type { CancelPaymentInput, RecordPaymentInput } from '@/schemas';
import { cancelPurchaseRecordPayment, recordPurchasePayment } from '@/services';
import type { PurchaseRecordView } from '@/types';

// Saves a payment or cancels one on a purchase record (T-78). A refused save sets
// `isFailed` and returns null, so the dialog can show that it did not save.
export const usePurchasePayments = () => {
  const [isSaving, setIsSaving] = useState(false);
  const [isFailed, setIsFailed] = useState(false);

  const run = useCallback(
    async (save: () => Promise<PurchaseRecordView>) => {
      setIsSaving(true);
      setIsFailed(false);
      try {
        return await save();
      } catch {
        setIsFailed(true);
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [],
  );

  const recordPayment = useCallback(
    (recordId: string, input: RecordPaymentInput) =>
      run(() => recordPurchasePayment(recordId, input)),
    [run],
  );

  const cancelPayment = useCallback(
    (recordId: string, paymentId: string, input: CancelPaymentInput) =>
      run(() => cancelPurchaseRecordPayment(recordId, paymentId, input)),
    [run],
  );

  return { recordPayment, cancelPayment, isSaving, isFailed };
};
