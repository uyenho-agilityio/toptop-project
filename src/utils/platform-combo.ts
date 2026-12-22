// The combo suggestion from a platform product file (T-156, spec m3-catalog, Q-MAP-6).
// The name says "Combo N" and the seller SKU ends with "_0N", with the same N. The base
// code is the SKU without that suffix. Derived when reading; nothing is stored.

import { COMBO_MAX_QUANTITY } from '@/constants';

// The pack words that mark a combo in the name: "Combo N" and, for milk packs, "Lốc N" (Q-MAP-6).
// These words and the SKU suffix rule fit the current milk shops only. For another shop or industry,
// update this pattern to that shop's naming; a name it does not match stays with the Admin.
const COMBO_IN_NAME = /(?:combo|lốc)\s+(\d+)/i;
// The pack word alone, with or without a number: a name with it is a combo (Q-MAP-4).
const COMBO_WORD = /(?:combo|lốc)/i;

// Whether a name or a variation carries a pack word. A product with one is a combo, so it never
// becomes an item of its own (Q-MAP-4): it is linked to its base item or stays pending.
export const hasComboWords = (text: string): boolean => COMBO_WORD.test(text);

export type ComboSuggestion = { baseCode: string; quantity: number };

export const suggestComboOf = (
  name: string,
  sellerSku: string | null,
): ComboSuggestion | null => {
  if (sellerSku === null) return null;
  const match = COMBO_IN_NAME.exec(name);
  if (!match) return null;
  const quantity = Number(match[1]);
  // A combo needs at least one unit and must fit the quantity column (Q-MAP-7).
  if (quantity < 1 || quantity > COMBO_MAX_QUANTITY) return null;
  const suffix = `_0${quantity}`;
  const code = sellerSku.trim();
  if (!code.endsWith(suffix)) return null;
  const baseCode = code.slice(0, -suffix.length);
  if (baseCode === '') return null;
  return { baseCode, quantity };
};

// The pack quantity of a combo: the N of "Combo N" or "Lốc N" in the name, else in the variation.
// Null when neither has a number in range, so the combo stays pending (Q-MAP-7).
export const comboQuantityOf = (
  name: string,
  variation: string | null = null,
): number | null => {
  for (const text of [name, variation ?? '']) {
    const match = COMBO_IN_NAME.exec(text);
    if (!match) continue;
    const quantity = Number(match[1]);
    if (quantity >= 1 && quantity <= COMBO_MAX_QUANTITY) return quantity;
  }
  return null;
};
