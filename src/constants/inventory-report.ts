// The Inventory reports (T-75, spec m3-inventory "Overview and analysis"). The Reports tab
// shows one section at a time; the URL names the section.
export const REPORT_SECTIONS = [
  'low',
  'out',
  'slow',
  'age',
  'movements',
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export const REPORT_SECTION_DEFAULT: ReportSection = 'low';

// Stock age bands in days (Q-ANL-2): under 30, 30 to 90, over 90. The upper limit of each band
// is exclusive for the first and inclusive for the second.
export const STOCK_AGE_BAND_DAYS = [30, 90] as const;

// Rows per page of the movement history.
export const MOVEMENT_PAGE_SIZE = 20;
