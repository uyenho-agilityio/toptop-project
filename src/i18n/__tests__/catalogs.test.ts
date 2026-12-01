import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/constants';
import { missingKeys } from '@/utils';
import en from '../messages/en.json';
import vi from '../messages/vi.json';

const catalogs = { en, vi };

describe('message catalogs', () => {
  it('should have one catalog for each language and no other', () => {
    expect(Object.keys(catalogs)).toEqual([...LOCALES]);
  });

  it('should give Vietnamese every English key', () => {
    expect(missingKeys(vi, en)).toEqual([]);
  });

  it('should give English every Vietnamese key', () => {
    expect(missingKeys(en, vi)).toEqual([]);
  });
});
