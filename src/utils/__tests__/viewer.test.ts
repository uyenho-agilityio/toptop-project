import { describe, expect, it } from 'vitest';
import { systemAdminViewer, viewerRoleKey } from '../viewer';

describe('systemAdminViewer', () => {
  it('should show the System Admin own name and email', () => {
    const viewer = systemAdminViewer({
      name: 'Ops Person',
      email: 'ops@example.com',
    });
    expect(viewer.user).toEqual({
      name: 'Ops Person',
      email: 'ops@example.com',
    });
  });

  it('should show no Business shops or modules', () => {
    const viewer = systemAdminViewer({
      name: 'Ops Person',
      email: 'ops@example.com',
    });
    expect(viewer.shops).toEqual([]);
    expect(viewer.modules).toEqual([]);
  });

  it('should leave the Business name empty, since a System Admin has no Business', () => {
    const viewer = systemAdminViewer({
      name: 'Ops Person',
      email: 'ops@example.com',
    });
    expect(viewer.business.name).toBe('');
  });
});

describe('viewerRoleKey', () => {
  it('should label the System Admin as systemAdmin', () => {
    const viewer = systemAdminViewer({ name: 'Ops', email: 'ops@example.com' });
    expect(viewerRoleKey(viewer)).toBe('systemAdmin');
  });

  it('should label a Business Admin as admin', () => {
    expect(viewerRoleKey({ role: 'admin', isSystemAdmin: false })).toBe(
      'admin',
    );
  });

  it('should label a Business member as user', () => {
    expect(viewerRoleKey({ role: 'user' })).toBe('user');
  });
});
