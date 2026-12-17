import { describe, expect, it } from 'vitest';
import { provinceSearchSchema } from '../province-search';

// The URL params of the province page (T-140). A bad or missing payment value falls back
// to All, never an error page (spec Q-OUT-6).
describe('provinceSearchSchema', () => {
  it('should default the payment filter to all', () => {
    expect(provinceSearchSchema.parse({}).payment).toBe('all');
  });

  it('should accept cod and prepaid', () => {
    expect(provinceSearchSchema.parse({ payment: 'cod' }).payment).toBe('cod');
    expect(provinceSearchSchema.parse({ payment: 'prepaid' }).payment).toBe(
      'prepaid',
    );
  });

  it('should fall back to all for an unknown payment value', () => {
    expect(provinceSearchSchema.parse({ payment: 'card' }).payment).toBe('all');
  });
});
