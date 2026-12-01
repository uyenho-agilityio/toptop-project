import { describe, expect, it } from 'vitest';
import { isSystemAdmin } from '../system-admin';

describe('isSystemAdmin', () => {
  it('should match the configured email', () => {
    expect(isSystemAdmin('owner@example.com', 'owner@example.com')).toBe(true);
  });

  it('should match a mixed-case Google email to the configured email', () => {
    expect(isSystemAdmin('Owner@Example.com', 'owner@example.com')).toBe(true);
  });

  it('should not match any other email', () => {
    expect(isSystemAdmin('other@example.com', 'owner@example.com')).toBe(false);
  });

  it('should match nobody when no System Admin is configured', () => {
    expect(isSystemAdmin('owner@example.com', null)).toBe(false);
  });

  it('should match nobody when the account has no email', () => {
    expect(isSystemAdmin(undefined, 'owner@example.com')).toBe(false);
  });
});
