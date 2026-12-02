// Business creation rules (spec m1-system-admin, T-124).

// A new Business starts active, with no data (spec Business creation).
export const BUSINESS_STATUS_ACTIVE = 'active';

// The role of the single Admin a new Business is created with (Q-SYS-4).
export const BUSINESS_ADMIN_ROLE = 'admin';

// The longest Business name the System Admin may enter.
export const BUSINESS_NAME_MAX_LENGTH = 100;
