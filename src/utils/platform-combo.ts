// The combo suggestion from a platform product file (T-156, spec m3-catalog, Q-MAP-6).
// The name says "Combo N" and the seller SKU ends with "_0N", with the same N. The base
// code is the SKU without that suffix. Derived when reading; nothing is stored.

const COMBO_IN_NAME = /combo\s+(\d+)/i;

export type ComboSuggestion = { baseCode: string; quantity: number };

export const suggestComboOf = (
  name: string,
  sellerSku: string | null,
): ComboSuggestion | null => {
  if (sellerSku === null) return null;
  const match = COMBO_IN_NAME.exec(name);
  if (!match) return null;
  const quantity = Number(match[1]);
  const suffix = `_0${quantity}`;
  const code = sellerSku.trim();
  if (!code.endsWith(suffix)) return null;
  const baseCode = code.slice(0, -suffix.length);
  if (baseCode === '') return null;
  return { baseCode, quantity };
};
