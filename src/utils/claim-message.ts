// The claim message for TikTok Shop support (T-143, spec m4-sales Q-CLM-7). It uses the order's
// own data only: never a buyer field. A field with no value is left out. The wording comes from
// the caller's translator, so the Vietnamese text lives in src/i18n/messages.

export type ClaimKindForMessage = 'failed_delivery' | 'return_refund';

export type ClaimMessageOrder = {
  orderId: string;
  shopName: string;
  /** The shipped or returned date as shown, or null. */
  date: string | null;
  /** The value as shown, or null. */
  value: string | null;
  /** The reason on the order, or null. */
  reason: string | null;
  /** The net shipping loss of a failed COD delivery as shown, or null. */
  netShippingLoss: string | null;
};

type Translate = (key: string, values?: Record<string, string>) => string;

const LINES: readonly [keyof ClaimMessageOrder, string][] = [
  ['orderId', 'claim.line.orderId'],
  ['shopName', 'claim.line.shop'],
  ['date', 'claim.line.date'],
  ['value', 'claim.line.value'],
  ['reason', 'claim.line.reason'],
  ['netShippingLoss', 'claim.line.netShippingLoss'],
];

/** The message for one order: a title line, then one line per field that has a value. */
export const buildClaimMessage = (
  kind: ClaimKindForMessage,
  order: ClaimMessageOrder,
  translate: Translate,
): string => {
  const lines = LINES.flatMap(([field, key]) => {
    const value = order[field];
    return value ? [translate(key, { [field]: value })] : [];
  });
  return [translate(`claim.${kind}.title`), ...lines].join('\n');
};
