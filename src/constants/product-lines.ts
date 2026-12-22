// The product lines of the shop, matched against platform product names (the shop's own
// names; spec m3-catalog, Q-MAP-4). Milk shops only: for another shop or industry, replace this
// list with that shop's lines. A keyword is lowercase and matched inside the name.
export type ProductLine = { name: string; keywords: readonly string[] };

export const PRODUCT_LINES: readonly ProductLine[] = [
  { name: 'ColosBaby Gold', keywords: ['colosbaby gold'] },
  { name: 'ColosBaby Lactoferrin', keywords: ['lactoferrin'] },
  { name: 'ColosBaby Bio Gold', keywords: ['bio gold'] },
  { name: 'ColosBaby Gold D3K2', keywords: ['d3k2'] },
  { name: 'ColosBaby IQ Gold', keywords: ['iq gold'] },
  { name: 'Colos Gain', keywords: ['colos gain', 'colosgain'] },
  { name: 'Oggi Gold', keywords: ['oggi gold'] },
  { name: 'Calokid Gold', keywords: ['calokid'] },
  { name: 'ColosIgG 24h', keywords: ['colosigg', 'igg 24h'] },
  { name: 'Nutifood GrowPLUS+', keywords: ['grow plus'] },
];
