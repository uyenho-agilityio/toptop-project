'use client';

import { useCallback, useEffect, useState } from 'react';
import { getPayables, HttpError } from '@/services';
import type { PayablesSummary } from '@/utils';

// Loads the payables figures (T-80) for the Suppliers tab. A refusal (403) sets `isDenied`
// and leaves the figures empty, so no money figure is shown to a User without the permission.
type Outcome = { figures: PayablesSummary | null; isDenied: boolean };

const fetchOutcome = (): Promise<Outcome> =>
  getPayables().then(
    figures => ({ figures, isDenied: false }),
    error => ({
      figures: null,
      isDenied: error instanceof HttpError && error.status === 403,
    }),
  );

export const usePayables = () => {
  const [figures, setFigures] = useState<PayablesSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDenied, setIsDenied] = useState(false);

  const applyOutcome = useCallback((outcome: Outcome) => {
    setFigures(outcome.figures);
    setIsDenied(outcome.isDenied);
    setIsLoading(false);
  }, []);

  const reload = useCallback(() => {
    setIsLoading(true);
    return fetchOutcome().then(applyOutcome);
  }, [applyOutcome]);

  useEffect(() => {
    let isCurrent = true;
    fetchOutcome().then(outcome => {
      if (isCurrent) applyOutcome(outcome);
    });
    return () => {
      isCurrent = false;
    };
  }, [applyOutcome]);

  return { figures, isLoading, isDenied, reload };
};
