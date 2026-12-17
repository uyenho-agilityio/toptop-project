import type { OrderSource } from '@/constants';

// The source of an order (T-55): read from the Creator Handle of the file, not from the
// Order Channel. A hand-entered order has no source. A file order with no handle, or
// with the shop's own handle (its livestream), is organic. Any other handle is a
// creator's, so the order is affiliate. A file never gives ads.

export type OrderSourceInput = {
  /** True for an order entered by hand (no file row). */
  isManual: boolean;
  /** `Creator Handle` of the file; null or blank when there is none. */
  creatorHandle: string | null;
  /** The shop's name, compared with the handle ignoring case and spaces. */
  shopName: string;
};

const normalize = (text: string) => text.trim().toLowerCase();

export const orderSource = ({
  isManual,
  creatorHandle,
  shopName,
}: OrderSourceInput): OrderSource | null => {
  if (isManual) return null;
  const handle = normalize(creatorHandle ?? '');
  if (handle === '' || handle === normalize(shopName)) return 'organic';
  return 'affiliate';
};
