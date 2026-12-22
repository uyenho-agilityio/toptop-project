import { describe, expect, it, vi } from 'vitest';
import { TEMPLATE_COLUMN_KEYS, TEMPLATE_FORMATS } from '@/constants';
import { templateTextsOf } from '../template-texts';

// The texts of the template files, read from the messages of the active language
// (spec m3-catalog, Q-TPL-2): each column's header and meaning, each format with its limit.

describe('templateTextsOf', () => {
  it('should read the header and meaning of every column from the messages', () => {
    const t = vi.fn((key: string) => `text:${key}`);

    const texts = templateTextsOf(t);

    expect(texts.columns.status).toEqual({
      header: 'text:columns.status.header',
      meaning: 'text:columns.status.meaning',
    });
    expect(Object.keys(texts.columns).sort()).toEqual(
      [...TEMPLATE_COLUMN_KEYS].sort(),
    );
  });

  it('should keep the limit placeholder in every format text', () => {
    const t = vi.fn((key: string) => key);

    const texts = templateTextsOf(t);

    expect(Object.keys(texts.formats).sort()).toEqual(
      [...TEMPLATE_FORMATS].sort(),
    );
    expect(t).toHaveBeenCalledWith('formats.text', { max: '{max}' });
  });
});
