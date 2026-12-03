import type { ChangeRecordType } from '@/constants';

// The change log as the Admin's page shows it (T-08). Values are the stored
// before and after fields of one change.
export type ChangeLogValues = Record<string, unknown> | null;

export type ChangeLogFilter = {
  recordType?: ChangeRecordType;
  /** Calendar days in the Business time zone, `YYYY-MM-DD`, both inclusive. */
  from?: string;
  to?: string;
  /** 1-based. */
  page?: number;
};

export type ChangeLogEntryView = {
  id: string;
  createdAt: string;
  actorName: string;
  actorEmail: string;
  action: string;
  recordType: ChangeRecordType;
  recordId: string;
  before: ChangeLogValues;
  after: ChangeLogValues;
};

export type ChangeLogPage = {
  entries: ChangeLogEntryView[];
  page: number;
  hasNext: boolean;
};
