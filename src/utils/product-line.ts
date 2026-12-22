import { PRODUCT_LINES } from '@/constants';
import { hasComboWords } from './platform-combo';

// The product line a text names (see PRODUCT_LINES), whatever its pack words. Null when no
// keyword matches.
export const lineOfText = (text: string): string | null => {
  const lower = text.toLowerCase();
  const line = PRODUCT_LINES.find(item =>
    item.keywords.some(keyword => lower.includes(keyword)),
  );
  return line?.name ?? null;
};

// The product line of a single product name. A combo name is not a single product, so it has no
// line of its own: it is linked to its line item through its pack quantity (Q-MAP-4, Q-MAP-7).
export const productLineOf = (name: string): string | null =>
  hasComboWords(name) ? null : lineOfText(name);
