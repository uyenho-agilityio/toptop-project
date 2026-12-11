'use client';

import { useCallback, useState } from 'react';
import type { ReceiveRecordInput } from '@/schemas';
import { receivePurchaseRecord } from '@/services';
import type { PurchaseRecordView } from '@/types';

// Confirms the delivery of a waiting purchase record (T-79). A refused save sets `isFailed`
// and returns null, so the dialog can show that it did not save.
export const usePurchaseReceive = () => {
  const [isSaving, setIsSaving] = useState(false);
  const [isFailed, setIsFailed] = useState(false);

  const receiveRecord = useCallback(
    async (
      recordId: string,
      input: ReceiveRecordInput,
    ): Promise<PurchaseRecordView | null> => {
      setIsSaving(true);
      setIsFailed(false);
      try {
        return await receivePurchaseRecord(recordId, input);
      } catch {
        setIsFailed(true);
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [],
  );

  return { receiveRecord, isSaving, isFailed };
};
