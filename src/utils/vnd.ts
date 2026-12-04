// A money amount in whole VND (spec Q-IMP-7, Q-ENG-7). Accepts `1234567`,
// `1.234.567`, `1,234,567`, an optional leading minus sign, a ₫ or VND mark
// before or after the number, and a fractional part made only of zeros. Any
// other fraction, a group of the wrong size or an unsafe integer is refused.
// Returns `null` when the text is not an amount.

const CURRENCY_MARK = /^(?:₫|VND)\s*|\s*(?:₫|VND)$/gi;
const AMOUNT = /^(-?)(\d+|\d{1,3}(?:[.,]\d{3})+)(?:[.,]00)?$/;

export const parseVnd = (text: string): number | null => {
  const cleaned = text.trim().replace(CURRENCY_MARK, '').trim();
  const match = AMOUNT.exec(cleaned);
  if (!match) return null;

  const value = Number(match[2].replace(/[.,]/g, ''));
  if (!Number.isSafeInteger(value)) return null;
  return match[1] === '-' && value !== 0 ? -value : value;
};
