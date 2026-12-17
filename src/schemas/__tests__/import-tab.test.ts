import { describe, expect, it } from 'vitest';
import { importTabSearchSchema } from '../import-tab';

describe('importTabSearchSchema', () => {
  it('should read the open tab from the URL', () => {
    expect(importTabSearchSchema.parse({ tab: 'templates' })).toEqual({
      tab: 'templates',
    });
    expect(importTabSearchSchema.parse({ tab: 'history' })).toEqual({
      tab: 'history',
    });
  });

  it('should open the file import when no tab is given', () => {
    expect(importTabSearchSchema.parse({})).toEqual({ tab: 'import' });
  });

  it('should open the file import when the tab in the URL is not known', () => {
    expect(importTabSearchSchema.parse({ tab: 'billing' })).toEqual({
      tab: 'import',
    });
  });
});
