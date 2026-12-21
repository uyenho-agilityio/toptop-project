// A platform product is a combo when its lines hold more than one item, or one item in a
// quantity above 1 (T-155, spec m3-catalog, P-CAT-3). The UI and the server use this one rule.
export const isComboLines = (lines: readonly { quantity: number }[]): boolean =>
  lines.length > 1 || lines.some(line => line.quantity > 1);
