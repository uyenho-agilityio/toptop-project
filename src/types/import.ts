import type {
  ENTRY_ERRORS,
  ImportRowErrorCode,
  OrderOutcome,
  PaymentMethod,
} from '@/constants';

// One problem found in one row of a file: the row number in the file, the column
// (the field of the row), and the stable code of the reason.
export type ImportProblem = {
  row: number;
  column: string;
  reason: ImportRowErrorCode | (typeof ENTRY_ERRORS)[keyof typeof ENTRY_ERRORS];
  /** For a repeated line or a conflicting order row: the first row it is compared with. */
  related?: number;
};

// The result of checking every row of a file (spec Q-IMP-3): refused as a whole
// when any row has a problem, with every problem listed; nothing else is written.
export type ImportCheck =
  { ok: true } | { ok: false; problems: ImportProblem[] };

// One data row of a file: its number as the spreadsheet shows it, and its values by
// the file's column names.
export type ImportFileRow = { row: number; values: Record<string, string> };

// The values of one order line that an import compares and writes (spec Q-IMP-3).
export type ImportLineFields = {
  productName: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
};

// The header of an order that an import compares: the order status as the file
// names it after `mapOrderStatus`, and the order time as an ISO string.
export type ImportOrderHeader = { status: string; orderTime: string };

// One line of an incoming order: the file row it came from, its line key (spec
// Q-DUP-2), and the stored values of its row (buyer columns already dropped).
export type IncomingLine = {
  row: number;
  key: string;
  sku: string;
  variation: string | null;
  fields: ImportLineFields;
  raw: Record<string, string>;
};

// The order fields a file carries for its outcome (spec m4-sales.md, Q-OUT-1, Q-OUT-6),
// taken from the first row of the order.
export type OrderOutcomeFields = {
  substatus: string | null;
  cancelReturnType: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  recipientProvince: string | null;
  paymentMethod: PaymentMethod;
  outcome: OrderOutcome;
};

export type IncomingOrder = {
  platformOrderId: string;
  header: ImportOrderHeader;
  outcome: OrderOutcomeFields;
  /** The file's Creator Handle, trimmed; null when the file has none (T-55). */
  creatorHandle: string | null;
  /** The file's Order Channel, trimmed; null when the file has none (T-55). */
  orderChannel: string | null;
  /** The file's Buyer Username, trimmed, or null. Only the repeat-buyer key is computed from it; it is never stored (T-149). */
  buyerUsername: string | null;
  lines: IncomingLine[];
};

export type StoredLine = {
  id: string;
  lineNo: number;
  key: string;
  fields: ImportLineFields;
};

export type StoredOrder = {
  id: string;
  platformOrderId: string;
  header: ImportOrderHeader;
  lines: StoredLine[];
};

// What an import will do with one incoming line (spec Q-DUP-2).
export type ImportLineChange = 'new' | 'updated' | 'unchanged';

// The values of one line as an import saves them: its order's header and its fields.
export type ImportValues = {
  header: ImportOrderHeader;
  fields: ImportLineFields;
};

// One value an import changes on a row: the name, the stored value and the new one.
export type ImportChangedValue = {
  field:
    | 'status'
    | 'orderTime'
    | 'productName'
    | 'quantity'
    | 'unitPrice'
    | 'discount';
  from: string | number | null;
  to: string | number | null;
};

export type PlannedLine = {
  row: number;
  change: ImportLineChange;
  storedId: string | null;
  lineNo: number;
  /** The values stored for this line now; null for a new line. Shown in the preview. */
  stored: ImportValues | null;
};

export type PlannedOrder = {
  platformOrderId: string;
  storedId: string | null;
  headerChanged: boolean;
  lines: PlannedLine[];
  /** Stored lines of this order that the file no longer has; they are kept. */
  notInFile: StoredLine[];
};

export type ImportPlanCounts = {
  total: number;
  new: number;
  updated: number;
  unchanged: number;
  notInFile: number;
};

export type ImportPlan = {
  orders: PlannedOrder[];
  counts: ImportPlanCounts;
};

// What the import API answers for a saved batch: its id and the counts of its plan.
export type ImportSaved = {
  batchId: string;
  counts: ImportPlanCounts;
  /** Orders stored as unclassified (spec m4-sales.md, Q-OUT-2). */
  unclassifiedOrders: number;
};

// One row of a preview: the file row, its order and SKU, and what the import would do.
export type ImportPreviewRow = {
  row: number;
  platformOrderId: string;
  sku: string;
  change: ImportLineChange;
  /** The values stored now; null for a new row. */
  before: ImportValues | null;
  /** The values the file gives the row. */
  after: ImportValues;
};

// One settlement or unsettled line in a preview: its order, the date (settled or
// expected), the amount, and what the import would do with it.
export type SettlementPreviewRow = {
  row: number;
  platformOrderId: string;
  date: string | null;
  amount: number;
  change: ImportLineChange;
};

// What the preview answers: the counts of every row and the first rows (spec Q-IMP-3).
// A settlement or unsettled file lists its rows in `settlementRows` instead of `rows`.
export type ImportPreview = {
  counts: ImportPlanCounts;
  /** The first and last day the file covers (T-148); null when the kind has none. */
  period: ImportPeriod | null;
  rows: ImportPreviewRow[];
  settlementRows?: SettlementPreviewRow[];
  /** True when the shop has no import yet: the Admin must confirm the shop (Q-IMP-9). */
  firstImport?: boolean;
};

// The first and last day a file covers, as yyyy-mm-dd in Vietnam time (T-148, spec Q-IMP-12).
export type ImportPeriod = { start: string; end: string };
