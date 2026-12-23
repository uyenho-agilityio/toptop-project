// The ABC defaults (T-141, spec Q-SAL-7): A is the first 80% of net revenue, B the next 15%,
// and C the last 5%. The Admin's threshold table holds the values; these are the start values.
export const ABC_A_SHARE_DEFAULT = 0.8;
export const ABC_B_SHARE_DEFAULT = 0.15;
// The shortest period: a shorter selected period uses the last 30 days.
export const ABC_MIN_DAYS = 30;
