import { describe, expect, it } from 'vitest';
import { RECORD_SOURCE_CODES } from '../source';

describe('record source constants', () => {
  it('lists the three sources from the spec: platform API, import file, manual entry', () => {
    expect(RECORD_SOURCE_CODES).toEqual([
      'platform_api',
      'import_file',
      'manual_entry',
    ]);
  });
});
