import type { ManualEntryRecordType } from '@/constants';

// What the manual entry API answers after a record is saved.
export type ManualEntrySaved = {
  id: string;
  recordType: ManualEntryRecordType;
  shopId: string;
};
