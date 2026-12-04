import { describe, expect, it } from 'vitest';
import {
  emptyViewer,
  personViewer,
  systemAdminViewer,
  viewerRoleKey,
} from '../viewer';

describe('personViewer', () => {
  const profile = {
    name: 'Trần Minh',
    email: 'minh@moc-mac.test',
    role: 'user' as const,
    businessName: 'Mộc Mạc',
  };

  it('should show the person own name, email, Business and granted modules', () => {
    const viewer = personViewer(profile, ['sales', 'inventory']);

    expect(viewer.user).toEqual({
      name: 'Trần Minh',
      email: 'minh@moc-mac.test',
    });
    expect(viewer.business).toEqual({ name: 'Mộc Mạc' });
    expect(viewer.modules).toEqual(['sales', 'inventory']);
    expect(viewer.role).toBe('user');
  });

  it('should show no shops, since shops are not in the database yet', () => {
    expect(personViewer(profile, []).shops).toEqual([]);
  });

  it('should carry the names of the shops with a connection issue (T-36)', () => {
    const viewer = personViewer(
      { ...profile, role: 'admin' as const },
      [],
      ['Hoa Mai TikTok'],
    );

    expect(viewer.connectionIssueShops).toEqual(['Hoa Mai TikTok']);
  });

  it('should carry no connection issue by default', () => {
    expect(personViewer(profile, []).connectionIssueShops).toEqual([]);
  });

  it('should carry the connection issues for an Admin only, never for a User (T-36)', () => {
    const admin = { ...profile, role: 'admin' as const };

    expect(
      personViewer(admin, [], ['Hoa Mai TikTok']).connectionIssueShops,
    ).toEqual(['Hoa Mai TikTok']);
    expect(
      personViewer(profile, [], ['Hoa Mai TikTok']).connectionIssueShops,
    ).toEqual([]);
  });
});

describe('emptyViewer', () => {
  it('should show no name, email, Business, shops or modules', () => {
    const viewer = emptyViewer();

    expect(viewer.user).toEqual({ name: '', email: '' });
    expect(viewer.business).toEqual({ name: '' });
    expect(viewer.shops).toEqual([]);
    expect(viewer.modules).toEqual([]);
  });
});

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
