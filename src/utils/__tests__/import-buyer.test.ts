import { describe, expect, it } from 'vitest';
import { BUYER_DROPPED_COLUMNS } from '@/constants';
import { storedValuesOf } from '../import-buyer';

// Buyer personal data is not stored (spec Q-IMP-10): the buyer columns are dropped
// before a row is stored; province and country are kept.
describe('storedValuesOf', () => {
  it('should drop every buyer column that is not kept', () => {
    const values: Record<string, string> = {
      'Order ID': 'FAKE-1',
      Recipient: 'Fake Buyer',
      'Phone #': '+84 900 000 000',
      'Detail Address': '1 Fake Street',
      'Buyer Username': 'fake_user',
      'Buyer Message': 'Fake message',
    };
    expect(storedValuesOf(values)).toEqual({ 'Order ID': 'FAKE-1' });
  });

  it('should keep province and country', () => {
    const values = { Country: 'Việt Nam', Province: 'Fake Province' };
    expect(storedValuesOf(values)).toEqual(values);
  });

  it('should drop each column listed in the constant and nothing else', () => {
    const values = Object.fromEntries(
      BUYER_DROPPED_COLUMNS.map(name => [name, 'x']),
    );
    expect(storedValuesOf({ ...values, 'SKU ID': '9000' })).toEqual({
      'SKU ID': '9000',
    });
  });
});
