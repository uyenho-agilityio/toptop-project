import { describe, expect, it } from 'vitest';
import { salesViewSchema } from '../sales-view';

describe('salesViewSchema', () => {
  it('should read a known tab from the URL', () => {
    expect(salesViewSchema.parse({ view: 'products' }).view).toBe('products');
  });

  it('should fall back to the overview tab for an unknown tab', () => {
    expect(salesViewSchema.parse({ view: 'everything' }).view).toBe('overview');
  });

  it('should open the overview tab when no tab is given', () => {
    expect(salesViewSchema.parse({}).view).toBe('overview');
  });
});
