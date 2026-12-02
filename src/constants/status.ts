// Statuses of an account (user) and a Business (organization), spec m1-system-admin
// Q-SYS-5. "Lock" and "deactivate" are suspended; "unlock" is active.
export const STATUS_ACTIVE = 'active';
export const STATUS_SUSPENDED = 'suspended';

// What the System Admin log records for a status change (system_audit_log.action).
export const STATUS_ACTION = {
  accountActivated: 'account.activated',
  accountSuspended: 'account.suspended',
  businessActivated: 'business.activated',
  businessSuspended: 'business.suspended',
} as const;
