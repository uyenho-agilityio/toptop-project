import { describe, expect, it } from 'vitest';
import { APP_MODULES } from '@/constants';
import type { ModuleCode, ShellViewer } from '@/types';
import {
  firstAllowedModule,
  getModuleRedirect,
  isEdit,
  isPermitted,
} from '../permissions';

const admin: ShellViewer = {
  role: 'admin',
  modules: [],
  business: { name: 'Biz' },
  shops: [],
  user: { name: 'A', email: 'a@example.com' },
};

const userWith = (modules: string[]): ShellViewer => ({
  ...admin,
  role: 'user',
  modules,
});

const systemAdmin: ShellViewer = {
  ...admin,
  isSystemAdmin: true,
  business: { name: '' },
};

describe('isPermitted', () => {
  it('should let an Admin open every module, Tax included', () => {
    for (const moduleCode of APP_MODULES) {
      expect(isPermitted(admin, { module: moduleCode })).toBe(true);
    }
  });

  it('should let a User open only granted modules and never Tax', () => {
    const viewer = userWith(['sales', 'tax']);
    expect(isPermitted(viewer, { module: 'sales' })).toBe(true);
    expect(isPermitted(viewer, { module: 'tax' })).toBe(false);
    expect(isPermitted(viewer, { module: 'finance' })).toBe(false);
  });

  it('should give a User with no grant no module at all', () => {
    const viewer = userWith([]);
    const allowed = APP_MODULES.filter(moduleCode =>
      isPermitted(viewer, { module: moduleCode }),
    );
    expect(allowed).toEqual([]);
  });

  it('should allow Ask AI for an Admin only', () => {
    expect(isPermitted(admin, 'ask-ai')).toBe(true);
    expect(isPermitted(userWith(['overview']), 'ask-ai')).toBe(false);
    expect(isPermitted(systemAdmin, 'ask-ai')).toBe(false);
  });

  it('should allow the Admin role check for an Admin and deny a User', () => {
    expect(isPermitted(admin, 'admin')).toBe(true);
    expect(isPermitted(userWith(['overview']), 'admin')).toBe(false);
  });

  it('should allow the System Admin check for the System Admin only', () => {
    expect(isPermitted(systemAdmin, 'system-admin')).toBe(true);
    expect(isPermitted(admin, 'system-admin')).toBe(false);
  });

  it('should give the System Admin no Business module or Ask AI access', () => {
    for (const moduleCode of APP_MODULES) {
      expect(isPermitted(systemAdmin, { module: moduleCode })).toBe(false);
    }
    expect(isPermitted(systemAdmin, 'admin')).toBe(false);
  });
});

describe('firstAllowedModule', () => {
  it('should return the first module of an Admin in menu order', () => {
    expect(firstAllowedModule(admin)).toBe('overview');
  });

  it('should return the first granted module of a User in menu order', () => {
    expect(firstAllowedModule(userWith(['reports', 'sales']))).toBe('sales');
  });

  it('should return nothing for a User with no grant', () => {
    expect(firstAllowedModule(userWith([]))).toBeUndefined();
  });

  it('should never return Tax for a User', () => {
    const picked: ModuleCode | undefined = firstAllowedModule(
      userWith(['tax']),
    );
    expect(picked).toBeUndefined();
  });

  it('should return nothing for the System Admin', () => {
    expect(firstAllowedModule(systemAdmin)).toBeUndefined();
  });
});

describe('getModuleRedirect', () => {
  it('should return null when the module may be opened', () => {
    expect(getModuleRedirect(['sales', 'reports'], 'reports')).toBeNull();
    expect(getModuleRedirect([...APP_MODULES], 'tax')).toBeNull();
  });

  it('should send a User who opens Tax to the first allowed module', () => {
    expect(getModuleRedirect(['reports', 'sales'], 'tax')).toBe('reports');
  });

  it('should send a User who opens a module without a grant to the first allowed module', () => {
    expect(getModuleRedirect(['sales'], 'finance')).toBe('sales');
  });

  it('should return undefined when no module is allowed', () => {
    expect(getModuleRedirect([], 'tax')).toBeUndefined();
  });
});

describe('isEdit', () => {
  it('should let an Admin edit Business data', () => {
    expect(isEdit(admin)).toBe(true);
  });

  it('should never let a User edit, even with every module granted', () => {
    expect(isEdit(userWith([...APP_MODULES]))).toBe(false);
  });

  it('should never let the System Admin edit Business data', () => {
    expect(isEdit(systemAdmin)).toBe(false);
  });
});
