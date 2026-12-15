'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSupplierAnalysis, HttpError } from '@/services';
import type { SupplierAnalysis } from '@/types';

// Loads the supplier analysis (T-81) for the filters and paging in the URL. A refusal (403)
// sets `isDenied` and leaves the analysis empty, so no money figure is shown to a User without
// the Suppliers permission (Q-PERM-2, Q-PERM-3).
type Outcome = { analysis: SupplierAnalysis | null; isDenied: boolean };

const fetchOutcome = (search: string): Promise<Outcome> =>
  getSupplierAnalysis(search).then(
    analysis => ({ analysis, isDenied: false }),
    error => ({
      analysis: null,
      isDenied: error instanceof HttpError && error.status === 403,
    }),
  );

export const useSupplierAnalysis = (search: string) => {
  const [analysis, setAnalysis] = useState<SupplierAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDenied, setIsDenied] = useState(false);

  const applyOutcome = useCallback((outcome: Outcome) => {
    setAnalysis(outcome.analysis);
    setIsDenied(outcome.isDenied);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let isCurrent = true;
    fetchOutcome(search).then(outcome => {
      if (isCurrent) applyOutcome(outcome);
    });
    return () => {
      isCurrent = false;
    };
  }, [search, applyOutcome]);

  return { analysis, isLoading, isDenied };
};
