// Customer cohort rules (spec m4-customers, Q-CUS-4). Windows in days after the first order.
export const COHORT_WINDOW_DAYS = [30, 60, 90] as const;

export type CohortWindowDays = (typeof COHORT_WINDOW_DAYS)[number];

// A cohort with fewer buyers than this is marked "little data".
export const MIN_COHORT_BUYERS = 20;
