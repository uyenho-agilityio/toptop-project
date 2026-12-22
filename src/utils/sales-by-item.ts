// Sales grouped by inventory item (T-50, design-t50.md round 5). An order line counts
// units of each component item of its listing: line quantity × component quantity.

export type SalesLine = {
  lineId: string;
  platformSku: string;
  quantity: number;
};

export type ListingComponent = {
  itemId: string;
  itemName: string;
  quantity: number;
};

export type ListingLink = {
  platformSku: string;
  linked: boolean;
  components: readonly ListingComponent[];
};

export const UNLINKED_ITEM_NAME = 'Chưa liên kết';

export type ItemRow = {
  itemId: string | null;
  itemName: string;
  units: number;
  lineIds: string[];
};

// Groups the lines by item. A line whose platform SKU has no linked listing goes to one
// unlinked row (itemId null), shown as "Chưa liên kết".
export const groupLinesByItem = (
  lines: readonly SalesLine[],
  listings: readonly ListingLink[],
): ItemRow[] => {
  const rows = new Map<string | null, ItemRow>();

  const addUnits = (
    itemId: string | null,
    itemName: string,
    line: SalesLine,
    units: number,
  ) => {
    const row = rows.get(itemId) ?? {
      itemId,
      itemName,
      units: 0,
      lineIds: [],
    };
    row.units += units;
    row.lineIds.push(line.lineId);
    rows.set(itemId, row);
  };

  for (const line of lines) {
    const listing = listings.find(
      candidate =>
        candidate.platformSku === line.platformSku && candidate.linked,
    );

    if (!listing) {
      addUnits(null, UNLINKED_ITEM_NAME, line, line.quantity);
      continue;
    }

    for (const component of listing.components) {
      addUnits(
        component.itemId,
        component.itemName,
        line,
        line.quantity * component.quantity,
      );
    }
  }

  return [...rows.values()];
};
