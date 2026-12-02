import { describe, expect, it } from 'vitest';
import { systemAdminViewer } from '../viewer';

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

  it('should not show the sample Business name', () => {
    const viewer = systemAdminViewer({
      name: 'Ops Person',
      email: 'ops@example.com',
    });
    expect(viewer.business.name).not.toMatch(/sample/i);
  });
});
