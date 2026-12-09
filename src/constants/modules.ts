// The app modules in menu order. Matches the `module` lookup table filled by the migrations.
export const APP_MODULES = [
  'overview',
  'sales',
  'inventory',
  'supplier',
  'marketing',
  'finance',
  'tax',
  'reports',
] as const;

// Modules a User never sees, whatever is granted (Tax, spec T-16).
export const USER_HIDDEN_MODULES = ['tax'] as const;
