import { describe, expect, it } from 'vitest';
import { IMPORT_HISTORY_MAX_PAGE } from '@/constants';
import { importHistorySearchSchema } from '../import-history';

describe('importHistorySearchSchema', () => {
  it('should read a page number from the URL', () => {
    expect(importHistorySearchSchema.parse({ page: '3' })).toEqual({ page: 3 });
  });

  it('should treat a blank page as the first page', () => {
    expect(importHistorySearchSchema.parse({ page: '' })).toEqual({
      page: undefined,
    });
  });

  it('should refuse a page below 1', () => {
    expect(() => importHistorySearchSchema.parse({ page: '0' })).toThrow();
  });

  it('should refuse a page above the highest page', () => {
    expect(() =>
      importHistorySearchSchema.parse({
        page: String(IMPORT_HISTORY_MAX_PAGE + 1),
      }),
    ).toThrow();
  });

  it('should refuse a page that is not a number', () => {
    expect(() => importHistorySearchSchema.parse({ page: 'two' })).toThrow();
  });
});
