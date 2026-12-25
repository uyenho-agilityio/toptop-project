// The period a file covers (T-148, spec m2-import-entry.md Q-IMP-12). Each row's day is a
// yyyy-mm-dd text in Vietnam time, so the first and last day are the smallest and largest
// texts: the order of the rows in the file does not matter.

export type ImportPeriod = { start: string; end: string };

/** The first and last day of the rows that have one, or null when no row has a day. */
export const periodOf = (days: (string | null)[]): ImportPeriod | null => {
  const known = days.filter((day): day is string => day !== null);
  if (known.length === 0) return null;
  const sorted = [...known].sort();
  return { start: sorted[0], end: sorted[sorted.length - 1] };
};
