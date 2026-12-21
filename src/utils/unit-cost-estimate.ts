// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5 and
// P-VAL-6). A single listing costs its listing price. A combo listing costs its price divided
// by N, rounded to whole VND.

export const estimateOf = (
  listingPrice: number,
  divisor: number | null,
): number =>
  divisor === null ? listingPrice : Math.round(listingPrice / divisor);

// The label key of the estimate's source: "from listing price" or "listing price divided by N".
export const estimateSourceOf = (
  divisor: number | null,
): 'listing_price' | 'listing_price_divided' =>
  divisor === null ? 'listing_price' : 'listing_price_divided';
