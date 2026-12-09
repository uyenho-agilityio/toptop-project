// Suppliers (T-76, spec m3-suppliers, Q-SUP-1). A supplier has a name (required) and
// optional contact details, a lead time and a credit period, all in whole days.

// Field limits, in characters.
export const SUPPLIER_NAME_MAX_LENGTH = 120;
export const SUPPLIER_CONTACT_MAX_LENGTH = 120;
export const SUPPLIER_PHONE_MAX_LENGTH = 20;
export const SUPPLIER_EMAIL_MAX_LENGTH = 254;
export const SUPPLIER_ADDRESS_MAX_LENGTH = 300;
export const SUPPLIER_NOTES_MAX_LENGTH = 1000;

// A phone is digits, spaces, dots or dashes, with an optional + at the start.
export const SUPPLIER_PHONE_PATTERN = /^\+?[0-9][0-9 .-]*$/;

// Lead time and credit days are whole days, from 0 to this many.
export const SUPPLIER_DAYS_MAX = 365;

// A supplier is active until the Admin deactivates it. It is never deleted.
export const SUPPLIER_STATUSES = ['active', 'inactive'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

// The change-log record type of a supplier (Q-LOG-1).
export const SUPPLIER_RECORD_TYPE = 'supplier';

// The page of the Suppliers tab, under the locale prefix.
export const SUPPLIER_PATH = '/supplier';
