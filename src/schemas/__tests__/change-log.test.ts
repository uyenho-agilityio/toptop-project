import { describe, expect, it } from 'vitest';
import { CHANGE_LOG_MAX_PAGE } from '@/constants';
import { changeLogSearchSchema } from '../change-log';

describe('changeLogSearchSchema', () => {
  it('should accept a record type, a day range and a page', () => {
    expect(
      changeLogSearchSchema.parse({
        type: 'member',
        from: '2026-12-01',
        to: '2026-12-03',
        page: '2',
      }),
    ).toEqual({
      type: 'member',
      from: '2026-12-01',
      to: '2026-12-03',
      page: 2,
    });
  });

  it('should treat blank fields as not set', () => {
    expect(
      changeLogSearchSchema.parse({ type: '', from: '', to: '', page: '' }),
    ).toEqual({
      type: undefined,
      from: undefined,
      to: undefined,
      page: undefined,
    });
  });

  it('should reject a record type that is not in the change log', () => {
    expect(changeLogSearchSchema.safeParse({ type: 'payroll' }).success).toBe(
      false,
    );
  });

  it('should reject a date that is not yyyy-mm-dd', () => {
    expect(
      changeLogSearchSchema.safeParse({ from: '03/12/2026' }).success,
    ).toBe(false);
  });

  it('should reject a page above the last page the log allows', () => {
    expect(
      changeLogSearchSchema.safeParse({ page: String(CHANGE_LOG_MAX_PAGE + 1) })
        .success,
    ).toBe(false);
    expect(
      changeLogSearchSchema.safeParse({ page: String(CHANGE_LOG_MAX_PAGE) })
        .success,
    ).toBe(true);
  });

  it('should reject a page below 1', () => {
    expect(changeLogSearchSchema.safeParse({ page: '0' }).success).toBe(false);
  });
});
