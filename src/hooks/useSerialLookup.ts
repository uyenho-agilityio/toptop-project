'use client';

import { useCallback, useState } from 'react';
import { HttpError, lookupSerial, type SerialLookupResult } from '@/services';

// Looks up one serial for the inventory box (T-136). A serial the Business does not hold sets
// `notFound`; any other refusal or a lost connection sets `isFailed`.
export const useSerialLookup = () => {
  const [result, setResult] = useState<SerialLookupResult | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const lookup = useCallback(async (serial: string) => {
    setIsSearching(true);
    setIsFailed(false);
    setNotFound(false);
    setResult(null);
    try {
      setResult(await lookupSerial(serial));
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) setNotFound(true);
      else setIsFailed(true);
    } finally {
      setIsSearching(false);
    }
  }, []);

  return { lookup, result, notFound, isFailed, isSearching };
};
