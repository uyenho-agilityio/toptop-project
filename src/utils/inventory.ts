import {
  INVENTORY_GENERATED_CODE_ALPHABET,
  INVENTORY_GENERATED_CODE_LENGTH,
  INVENTORY_GENERATED_CODE_PREFIX,
  type InventoryItemStatus,
} from '@/constants';
import type { Variant } from '@/types';

// Pure helpers of the Inventory list (T-64). The server and the screen both use them.

// A new SKU code when the Admin leaves the code empty (Q-CAT-4). The random source is
// a parameter so a test can fix the result; the server passes Math.random.
export const generateSkuCode = (random: () => number = Math.random): string => {
  const characters = Array.from(
    { length: INVENTORY_GENERATED_CODE_LENGTH },
    () =>
      INVENTORY_GENERATED_CODE_ALPHABET[
        Math.floor(random() * INVENTORY_GENERATED_CODE_ALPHABET.length)
      ],
  );
  return `${INVENTORY_GENERATED_CODE_PREFIX}${characters.join('')}`;
};

// Escapes the characters LIKE treats as patterns, so a search for "50%" finds "50%"
// and not every name.
export const escapeLikePattern = (text: string): string =>
  text.replace(/[\\%_]/g, '\\$&');

// The variant values of an item, joined for display (Q-CAT-3); null without a variant.
export const itemVariantText = (
  optionValues: readonly string[],
): string | null => (optionValues.length > 0 ? optionValues.join(' / ') : null);

// The colour of a status badge: a status colour only says the status (ui-ux rules).
export const itemStatusVariant = (status: InventoryItemStatus): Variant => {
  if (status === 'draft') return 'warning';
  if (status === 'active') return 'success';
  return 'secondary';
};
