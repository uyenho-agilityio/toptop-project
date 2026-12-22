import { PRODUCT_LINES } from '@/constants';
import { hasComboWords } from './platform-combo';

// The product line a platform product name belongs to (see PRODUCT_LINES). A combo name
// matches no line: it is linked to its base item, never made an item of its own (Q-MAP-4).
// Returns null when no keyword matches.
export const productLineOf = (name: string): string | null => {
  if (hasComboWords(name)) return null;
  const lower = name.toLowerCase();
  const line = PRODUCT_LINES.find(item =>
    item.keywords.some(keyword => lower.includes(keyword)),
  );
  return line?.name ?? null;
};
