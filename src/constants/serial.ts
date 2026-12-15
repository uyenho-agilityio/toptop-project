// Serial and IMEI tracking (T-136, spec m3-inventory Q-TRK-5). One row per unit.
export const SERIAL_STATUSES = [
  'in_stock',
  'sold',
  'returned_sellable',
  'returned_damaged',
] as const;
export type SerialStatus = (typeof SERIAL_STATUSES)[number];

// Largest number of serials one range entry may create.
export const SERIAL_RANGE_MAX = 1000;
export const SERIAL_MAX_LENGTH = 40;
export const SERIAL_PATTERN = /^[A-Za-z0-9-]+$/;
export const SERIAL_RANGE_PATTERN = /^[0-9]+$/;

// Orders created from this moment on need their serials (T-136). Orders created before it are
// not counted: their serial data was never entered, so they are left out of the waiting list
// and cannot be assigned. Set when the serial rule went live for the test data.
export const SERIAL_TRACKING_FROM = new Date('2026-12-15T14:30:00+07:00');
