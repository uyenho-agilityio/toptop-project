// Where a record came from. Matches the `record_source` lookup table filled by the migrations.
export const RECORD_SOURCE_CODES = [
  'platform_api',
  'import_file',
  'manual_entry',
] as const;

export type RecordSourceCode = (typeof RECORD_SOURCE_CODES)[number];
