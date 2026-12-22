// The product lines of the shop, matched against platform product names (the shop's own
// names; spec m3-catalog, Q-MAP-4). Milk shops only: for another shop or industry, replace this
// list with that shop's lines. A keyword is lowercase and matched inside the name.
// alwaysCreate: the line gets its draft item even when no platform product matches it yet.
export type ProductLine = {
  name: string;
  keywords: readonly string[];
  alwaysCreate?: boolean;
};

export const PRODUCT_LINES: readonly ProductLine[] = [
  // Ready-to-drink milk: its own line, listed before the powder line it shares a brand with.
  { name: 'ColosBaby Gold sữa nước 110ml', keywords: ['sữa pha sẵn', '110ml'] },
  { name: 'ColosBaby Gold', keywords: ['colosbaby gold'] },
  { name: 'ColosBaby Lactoferrin', keywords: ['lactoferrin'] },
  { name: 'ColosBaby Bio Gold', keywords: ['bio gold'], alwaysCreate: true },
  { name: 'ColosBaby Gold D3K2', keywords: ['d3k2'], alwaysCreate: true },
  { name: 'ColosBaby IQ Gold', keywords: ['iq gold'], alwaysCreate: true },
  { name: 'Colos Gain', keywords: ['colos gain', 'colosgain'] },
  { name: 'Oggi Gold', keywords: ['oggi gold'] },
  { name: 'Calokid Gold', keywords: ['calokid'] },
  { name: 'ColosIgG 24h', keywords: ['colosigg', 'igg 24h'] },
  { name: 'Nutifood GrowPLUS+', keywords: ['grow plus'] },
];
