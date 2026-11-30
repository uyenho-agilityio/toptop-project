import { describe, expect, it } from 'vitest';
import type { ModuleCode } from '@/types';
import { getMenu } from '../menu';

const ALL: ModuleCode[] = [
  'overview',
  'sales',
  'marketing',
  'inventory',
  'supplier',
  'finance',
  'tax',
  'reports',
];

describe('getMenu', () => {
  it('gives an Admin the 8 modules in order, Settings and the AI Assistant', () => {
    expect(getMenu({ role: 'admin', modules: [] })).toEqual({
      modules: ALL,
      showSettings: true,
      showAskAi: true,
    });
  });

  it('gives a User only the granted modules, in menu order', () => {
    expect(
      getMenu({ role: 'user', modules: ['reports', 'sales', 'overview'] }),
    ).toEqual({
      modules: ['overview', 'sales', 'reports'],
      showSettings: false,
      showAskAi: false,
    });
  });

  it('never shows Tax to a User, even when it is passed in', () => {
    expect(getMenu({ role: 'user', modules: ALL }).modules).toEqual([
      'overview',
      'sales',
      'marketing',
      'inventory',
      'supplier',
      'finance',
      'reports',
    ]);
  });

  it('drops unknown and repeated codes', () => {
    expect(
      getMenu({ role: 'user', modules: ['sales', 'crm', 'sales'] }).modules,
    ).toEqual(['sales']);
  });

  it('gives a User with no grant an empty menu', () => {
    expect(getMenu({ role: 'user', modules: [] }).modules).toEqual([]);
  });
});
