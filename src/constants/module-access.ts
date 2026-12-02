// Levels a grant can take for a module (T-13, spec Q-AUTH-2). Only `view` is stored
// (one row per member and module); `none` means the row is removed, so no row is
// No Access.
export const MODULE_ACCESS_LEVEL = {
  view: 'view',
  none: 'none',
} as const;
