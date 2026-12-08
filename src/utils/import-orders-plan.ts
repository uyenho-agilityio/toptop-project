import type {
  ImportLineFields,
  ImportOrderHeader,
  ImportPlan,
  IncomingOrder,
  PlannedLine,
  StoredLine,
  StoredOrder,
} from '@/types';

// Plans an orders import before anything is written (spec Q-DUP-1, Q-DUP-2): every
// incoming line is new, updated or unchanged against the stored line of the same key;
// a stored line the file no longer has is kept and counted as not in this file.
// Stored orders the file does not mention are left out of the plan.

const sameHeader = (a: ImportOrderHeader, b: ImportOrderHeader) =>
  a.status === b.status && a.orderTime === b.orderTime;

const sameFields = (a: ImportLineFields, b: ImportLineFields) =>
  a.productName === b.productName &&
  a.quantity === b.quantity &&
  a.unitPrice === b.unitPrice &&
  a.discount === b.discount;

const highestLineNo = (lines: readonly StoredLine[]) =>
  lines.reduce((max, line) => Math.max(max, line.lineNo), 0);

export const planOrderImport = (
  incoming: readonly IncomingOrder[],
  stored: readonly StoredOrder[],
): ImportPlan => {
  const storedByPlatformId = new Map(
    stored.map(order => [order.platformOrderId, order]),
  );
  const counts = { total: 0, new: 0, updated: 0, unchanged: 0, notInFile: 0 };

  const orders = incoming.map(order => {
    const existing = storedByPlatformId.get(order.platformOrderId) ?? null;
    const storedLines = existing?.lines ?? [];
    const headerChanged =
      existing !== null && !sameHeader(existing.header, order.header);
    const linesByKey = new Map(storedLines.map(line => [line.key, line]));
    const seenKeys = new Set<string>();
    let nextLineNo = highestLineNo(storedLines) + 1;

    const lines: PlannedLine[] = order.lines.map(line => {
      counts.total += 1;
      seenKeys.add(line.key);
      const found = linesByKey.get(line.key);

      if (!found) {
        counts.new += 1;
        return {
          row: line.row,
          change: 'new',
          storedId: null,
          lineNo: nextLineNo++,
          stored: null,
        };
      }

      const isUpdated = headerChanged || !sameFields(found.fields, line.fields);
      if (isUpdated) counts.updated += 1;
      else counts.unchanged += 1;
      return {
        row: line.row,
        change: isUpdated ? 'updated' : 'unchanged',
        storedId: found.id,
        lineNo: found.lineNo,
        stored: existing
          ? { header: existing.header, fields: found.fields }
          : null,
      };
    });

    const notInFile = storedLines.filter(line => !seenKeys.has(line.key));
    counts.notInFile += notInFile.length;

    return {
      platformOrderId: order.platformOrderId,
      storedId: existing?.id ?? null,
      headerChanged,
      lines,
      notInFile,
    };
  });

  return { orders, counts };
};
