// Classifies the rows of a valid file (spec Q-DUP-1, Q-DUP-2). Pure: the server
// runs it on the keys and values it reads, and writes nothing here.

export type RowChange = 'new' | 'updated' | 'unchanged';

type Values = Record<string, unknown>;

// Two stored or incoming values are the same when both are missing, or when they
// have the same text. Callers pass the same kinds of value for both sides, so a
// number and its text form (1234567 and "1234567") compare as the same amount.
const sameValue = (stored: unknown, incoming: unknown): boolean => {
  const storedMissing = stored === undefined || stored === null;
  const incomingMissing = incoming === undefined || incoming === null;
  if (storedMissing || incomingMissing)
    return storedMissing === incomingMissing;
  return String(stored) === String(incoming);
};

// `new` when no stored record has the key (stored is undefined); `updated` when
// one value differs in either direction; otherwise `unchanged`, so nothing is
// written for it.
export const classifyRow = (
  stored: Values | undefined,
  incoming: Values,
): RowChange => {
  if (stored === undefined) return 'new';
  const fields = new Set([...Object.keys(stored), ...Object.keys(incoming)]);
  for (const field of fields) {
    if (!sameValue(stored[field], incoming[field])) return 'updated';
  }
  return 'unchanged';
};

// The keys that appear more than once in one file, each once, in the order they
// first repeat. A repeated key refuses the file (Q-DUP-2); the caller groups the
// lines of an order before it calls this.
export const findRepeatedKeys = (keys: readonly string[]): string[] => {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) repeated.add(key);
    else seen.add(key);
  }
  return [...repeated];
};
