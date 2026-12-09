// Inventory items (T-64, spec m3-catalog "Item list", Q-CAT-2 to Q-CAT-5). An item is
// one sellable variant of a product; the list shows one row per item.

// Field limits, in characters. A name and a unit are required; a category and a code
// are optional (Q-CAT-4, Q-CAT-5).
export const INVENTORY_NAME_MAX_LENGTH = 120;
export const INVENTORY_UNIT_MAX_LENGTH = 20;
export const INVENTORY_CATEGORY_MAX_LENGTH = 60;
export const INVENTORY_CODE_MAX_LENGTH = 40;

// A code starts with a letter or digit, then letters, digits, dots, dashes or underscores.
export const INVENTORY_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// The largest selling price accepted, in whole VND (fits a bigint column and a JS number).
export const INVENTORY_PRICE_MAX = 999_999_999_999;

// The item states the database holds. `draft` is "Pending confirmation": an item the
// platform file created and the Admin has not confirmed yet (Q-MAP-4).
export const INVENTORY_ITEM_STATUSES = ['draft', 'active', 'inactive'] as const;
export type InventoryItemStatus = (typeof INVENTORY_ITEM_STATUSES)[number];

// The states the Admin sets by hand. `draft` is set only by an import (T-65).
export const INVENTORY_EDIT_STATUSES = ['active', 'inactive'] as const;

// The change-log action names for the item records (Q-LOG-1).
export const INVENTORY_ITEM_RECORD_TYPE = 'inventory_item';

// The page of the Inventory tab, under the locale prefix.
export const INVENTORY_PATH = '/inventory';

// Prefix of a generated code when the Admin leaves the code empty (Q-CAT-4).
export const INVENTORY_GENERATED_CODE_PREFIX = 'SKU-';
// Characters a generated code uses: no 0, O, 1 or I, so a code reads clearly.
export const INVENTORY_GENERATED_CODE_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVENTORY_GENERATED_CODE_LENGTH = 8;
// How many fresh codes the server tries before it refuses the save.
export const INVENTORY_GENERATED_CODE_ATTEMPTS = 5;
