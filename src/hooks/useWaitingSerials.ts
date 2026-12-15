'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  assignSerials,
  listWaitingSerials,
  type WaitingSerialLine,
} from '@/services';

// The order lines still missing serials, and the packing step that links serials to them
// (T-136, Q-TRK-5). A refused save keeps the list and sets `saveFailed`.
export const useWaitingSerials = () => {
  const [lines, setLines] = useState<WaitingSerialLine[]>([]);
  const [units, setUnits] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isFailed, setIsFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const loadList = useCallback(
    () =>
      listWaitingSerials()
        .then(
          result => {
            setLines(result.lines);
            setUnits(result.units);
            setIsFailed(false);
          },
          () => setIsFailed(true),
        )
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    let isCurrent = true;
    listWaitingSerials()
      .then(
        result => {
          if (!isCurrent) return;
          setLines(result.lines);
          setUnits(result.units);
          setIsFailed(false);
        },
        () => {
          if (isCurrent) setIsFailed(true);
        },
      )
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const assign = useCallback(
    async (orderLineId: string, skuId: string, serials: string[]) => {
      setIsSaving(true);
      setSaveFailed(false);
      try {
        await assignSerials(orderLineId, { skuId, serials });
        await loadList();
        return true;
      } catch {
        setSaveFailed(true);
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [loadList],
  );

  return { lines, units, isLoading, isFailed, isSaving, saveFailed, assign };
};
