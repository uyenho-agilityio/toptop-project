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
  it('should give an Admin the 8 modules in order, Settings and the AI Assistant', () => {
    expect(getMenu({ role: 'admin', modules: [] })).toEqual({
      modules: ALL,
      showSettings: true,
      showAskAi: true,
    });
  });

  it('should give a User only the granted modules, in menu order', () => {
    expect(
      getMenu({ role: 'user', modules: ['reports', 'sales', 'overview'] }),
    ).toEqual({
      modules: ['overview', 'sales', 'reports'],
      showSettings: false,
      showAskAi: false,
    });
  });

  it('should never show Tax to a User, even when it is passed in', () => {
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

  it('should drop unknown and repeated codes', () => {
    expect(
      getMenu({ role: 'user', modules: ['sales', 'crm', 'sales'] }).modules,
    ).toEqual(['sales']);
  });

  it('should give a User with no grant an empty menu', () => {
    expect(getMenu({ role: 'user', modules: [] }).modules).toEqual([]);
  });

  it('should show the System Admin no Business module, even though its role is admin', () => {
    expect(
      getMenu({ role: 'admin', modules: [], isSystemAdmin: true }).modules,
    ).toEqual([]);
  });

  it('should never show the System Admin Finance, Tax, Settings or Ask AI', () => {
    const menu = getMenu({ role: 'admin', modules: [], isSystemAdmin: true });
    expect(menu.modules).not.toContain('finance');
    expect(menu.modules).not.toContain('tax');
    expect(menu.showAskAi).toBe(false);
    expect(menu.showSettings).toBe(false);
  });

  it('should keep every module and Ask AI for a Business Admin', () => {
    const menu = getMenu({ role: 'admin', modules: [], isSystemAdmin: false });
    expect(menu.modules).toEqual(ALL);
    expect(menu.showAskAi).toBe(true);
  });
});
