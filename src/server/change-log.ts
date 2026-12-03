import 'server-only';

import type { ChangeRecordType } from '@/constants';
import type { BusinessContext } from './database';
import { dataChangeLog } from './database/tables';

// The data change log (T-08, Q-LOG-1). Every Admin change to Business data writes
// one entry in the same transaction as the change, so a change never happens
// without its entry. The caller passes only the fields it changed.

export type { ChangeRecordType };

export type ChangeValues = Record<string, unknown> | null;

export type ChangeEntry = {
  action: string;
  recordType: ChangeRecordType;
  recordId: string;
  before?: ChangeValues;
  after?: ChangeValues;
};

// A key with one of these words is a secret in any casing or nesting, so it is
// never written (Q-LOG-1, Q-CON-3). Refused, not silently dropped, so the bug
// shows at once.
const SECRET_KEY = /token|secret|password|hash/i;

const findSecretKey = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return value.map(findSecretKey).find(Boolean);
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) return key;
      const found = findSecretKey(nested);
      if (found) return found;
    }
  }
  return undefined;
};

export const assertNoSecrets = (value: unknown): void => {
  const key = findSecretKey(value);
  if (key)
    throw new Error(
      `Change log refused: key "${key}" looks like a secret and is never written`,
    );
};

// Writes one entry inside the caller's Business transaction (`withBusiness`).
// The actor is the signed-in Admin from the context.
export const recordChange = async (
  context: BusinessContext,
  entry: ChangeEntry,
): Promise<void> => {
  assertNoSecrets(entry.before ?? null);
  assertNoSecrets(entry.after ?? null);

  await context.tx.insert(dataChangeLog).values({
    businessId: context.businessId,
    actorUserId: context.userId,
    action: entry.action,
    recordType: entry.recordType,
    recordId: entry.recordId,
    before: entry.before ?? null,
    after: entry.after ?? null,
  });
};
