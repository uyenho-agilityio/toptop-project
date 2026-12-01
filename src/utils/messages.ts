/** A message catalog: nested objects whose leaves are message strings. */
type Catalog = { [key: string]: string | Catalog };

const isCatalog = (value: unknown): value is Catalog =>
  typeof value === 'object' && value !== null;

/**
 * The active catalog with every key it lacks filled from `fallback`
 * (English), so a missing translation shows English text (spec T-129 edge cases).
 * Keys that only the active catalog has are dropped; the catalog parity test
 * keeps both catalogs on the same keys.
 */
export const withFallback = (messages: Catalog, fallback: Catalog): Catalog =>
  Object.fromEntries(
    Object.entries(fallback).map(([key, value]) => {
      const own = messages[key];
      if (isCatalog(value)) {
        return [key, withFallback(isCatalog(own) ? own : {}, value)];
      }
      return [key, typeof own === 'string' ? own : value];
    }),
  );

/** Dotted key paths that `fallback` has and the active catalog lacks. */
export const missingKeys = (
  messages: Catalog,
  fallback: Catalog,
  prefix = '',
): string[] =>
  Object.entries(fallback).flatMap(([key, value]) => {
    const path = `${prefix}${key}`;
    const own = messages[key];
    if (isCatalog(value)) {
      return missingKeys(isCatalog(own) ? own : {}, value, `${path}.`);
    }
    return typeof own === 'string' ? [] : [path];
  });
