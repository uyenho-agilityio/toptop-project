import {
  ENTRY_ERRORS,
  IMPORT_ROW_ERRORS,
  LISTING_NAME_MAX_LENGTH,
} from '@/constants';
import type { ImportCheck, ImportFileRow, ImportProblem } from '@/types';
import { buildCheck } from './import-check';
import { idReasonOf } from './import-ids';
import { storedValuesOf } from './import-buyer';
import { parseVnd } from './vnd';
import { WAREHOUSE_PREFIX } from './platform-stock';

// Checks and classifies the rows of a TikTok Shop product file before anything is
// written (T-135, spec m3-catalog, Q-MAP-1, Q-MAP-5). One row is one platform SKU,
// keyed by `sku_id` (the seller's code is not a key). Price and stock are kept for
// reference only and never used as stock or cost.

const E = ENTRY_ERRORS;

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

const orNull = (text: string): string | null => (text === '' ? null : text);

// The warehouse cells of a row as text, sorted by column, so two rows compare by value
// (T-156, Q6). Blank cells stay in the text: a cell that became filled is a change.
export const warehousesTextOf = (values: Record<string, string>): string =>
  JSON.stringify(
    Object.keys(values)
      .filter(column => column.startsWith(WAREHOUSE_PREFIX))
      .sort()
      .map(column => [column, (values[column] ?? '').trim()]),
  );

const problemsOf = (item: ImportFileRow): ImportProblem[] => {
  const problems: ImportProblem[] = [];
  const add = (column: string, reason: ImportProblem['reason']) =>
    problems.push({ row: item.row, column, reason });
  const { values } = item;

  for (const column of ['sku_id', 'product_name']) {
    if (textOf(values, column) === '') add(column, E.required);
  }

  for (const column of ['product_id', 'sku_id']) {
    const reason = idReasonOf(textOf(values, column));
    if (reason) add(column, reason);
  }

  const price = textOf(values, 'price');
  if (price !== '' && parseVnd(price) === null) add('price', E.wholeNumber);
  return problems;
};

const duplicatesOf = (rows: readonly ImportFileRow[]): ImportProblem[] => {
  const firstRow = new Map<string, number>();
  const problems: ImportProblem[] = [];
  for (const item of rows) {
    const sku = textOf(item.values, 'sku_id');
    if (sku === '') continue;
    const first = firstRow.get(sku);
    if (first === undefined) {
      firstRow.set(sku, item.row);
      continue;
    }
    problems.push({
      row: item.row,
      column: 'sku_id',
      reason: IMPORT_ROW_ERRORS.duplicateKey,
      related: first,
    });
  }
  return problems;
};

// Refuses the whole file when any row has a problem (spec Q-IMP-3, decided in T-135 Q3).
export const checkProductRows = (rows: readonly ImportFileRow[]): ImportCheck =>
  buildCheck([...rows.flatMap(problemsOf), ...duplicatesOf(rows)]);

// A platform product line as the import writes it. `price` and `status` are the file's
// text; they are read back from the listing's raw row when comparing.
export type ProductLine = {
  row: number;
  platformSkuId: string;
  sellerSku: string | null;
  name: string;
  variation: string | null;
  price: string | null;
  status: string | null;
  warehouses: string;
  raw: Record<string, string>;
};

export const productLinesOf = (rows: readonly ImportFileRow[]): ProductLine[] =>
  rows.map(item => {
    const { values } = item;
    return {
      row: item.row,
      platformSkuId: textOf(values, 'sku_id'),
      sellerSku: orNull(textOf(values, 'seller_sku')),
      name: textOf(values, 'product_name').slice(0, LISTING_NAME_MAX_LENGTH),
      variation: orNull(textOf(values, 'variation_value')),
      price: orNull(textOf(values, 'price')),
      status: orNull(textOf(values, 'product_status')),
      warehouses: warehousesTextOf(values),
      raw: storedValuesOf(values),
    };
  });

// A stored platform product, as the comparison needs it. Price and status are null for a
// listing made from an order file, which has no product values yet.
export type StoredProduct = {
  name: string;
  variation: string | null;
  sellerSku: string | null;
  price: string | null;
  status: string | null;
  warehouses: string;
};

export type ProductChange = 'new' | 'updated' | 'unchanged';

// Classifies one line against what is stored for its sku_id (spec Q-DUP-2 style):
// new when nothing is stored; updated when any value the import keeps differs.
export const productChangeOf = (
  line: ProductLine,
  stored: StoredProduct | undefined,
): ProductChange => {
  if (!stored) return 'new';
  const same =
    stored.name === line.name &&
    stored.variation === line.variation &&
    stored.sellerSku === line.sellerSku &&
    stored.price === line.price &&
    stored.status === line.status &&
    stored.warehouses === line.warehouses;
  return same ? 'unchanged' : 'updated';
};
