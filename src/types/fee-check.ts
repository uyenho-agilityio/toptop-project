// The fee check tolerances (T-144, Q-THR-1): a fraction of the order value, and whole VND.
export type FeeThresholds = {
  tolerancePoints: number;
  toleranceVnd: number;
};
