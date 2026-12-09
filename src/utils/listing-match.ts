// Automatic link rule for platform products (T-65, spec m3-catalog, P-CAT-1).

export const findAutoLinkItemId = (
  sellerCode: string,
  items: { id: string; code: string }[],
  listingCodes: string[],
): string | null => {
  const matches = items.filter(item => item.code === sellerCode);
  const products = listingCodes.filter(code => code === sellerCode);
  return matches.length === 1 && products.length === 1 ? matches[0].id : null;
};
