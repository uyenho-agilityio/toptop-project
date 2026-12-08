// A quantity of an order line: a whole number above 0 (spec Q-IMP-7). Read from text
// (a CSV cell or a typed value) or from a number (an Excel cell). Returns `null`
// when it is not one.

export const parseQuantity = (value: string | number): number | null => {
  const count = typeof value === 'number' ? value : Number(value.trim());
  const isText = typeof value === 'string';
  if (isText && !/^\d+$/.test(value.trim())) return null;
  if (!Number.isSafeInteger(count) || count < 1) return null;
  return count;
};
