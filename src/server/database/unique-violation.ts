import 'server-only';

// Whether an error is a Postgres unique violation (SQLSTATE 23505). Drizzle wraps
// the driver error in `cause`, so both places are checked.
export const isUniqueViolation = (error: unknown): boolean => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : undefined;
  const causeCode =
    typeof error === 'object' && error !== null && 'cause' in error
      ? (error.cause as { code?: unknown } | undefined)?.code
      : undefined;
  return code === '23505' || causeCode === '23505';
};
