import { describe, expect, it } from 'vitest';
import {
  accessRedirect,
  invitePath,
  isPublicPath,
  noAccessPath,
  signInPath,
  signInRedirect,
} from '../paths';

describe('isPublicPath', () => {
  it.each(['/sign-in', '/sign-in/', '/en/sign-in', '/vi/sign-in'])(
    'should treat %s as public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(true);
    },
  );

  it.each(['/', '/sales', '/sign-in-later', '/fr/sign-in', '/vi/sales'])(
    'should treat %s as not public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(false);
    },
  );
});

describe('signInPath', () => {
  it('should point to the sign-in page without a locale prefix', () => {
    expect(signInPath()).toBe('/sign-in');
  });
});

describe('signInRedirect', () => {
  it('should send a signed-out visitor of a page to the sign-in page', () => {
    expect(signInRedirect({ pathname: '/', isSignedIn: false })).toBe(
      '/sign-in',
    );
    expect(signInRedirect({ pathname: '/sales', isSignedIn: false })).toBe(
      '/sign-in',
    );
  });

  it('should let a signed-in visitor through', () => {
    expect(signInRedirect({ pathname: '/', isSignedIn: true })).toBeNull();
  });

  it('should never redirect the sign-in page itself', () => {
    expect(
      signInRedirect({ pathname: '/sign-in', isSignedIn: false }),
    ).toBeNull();
  });
});

describe('noAccessPath', () => {
  it('should point to the no-access page without a locale prefix', () => {
    expect(noAccessPath()).toBe('/no-access');
  });
});

describe('accessRedirect', () => {
  it('should send a signed-out person to the sign-in page', () => {
    expect(
      accessRedirect({
        status: 'signed_out',
        isNoAccessPage: false,
      }),
    ).toBe('/sign-in');
  });

  it('should send a blocked person to the no-access page', () => {
    expect(
      accessRedirect({
        status: 'blocked',
        isNoAccessPage: false,
      }),
    ).toBe('/no-access');
  });

  it('should keep a blocked person on the no-access page', () => {
    expect(
      accessRedirect({ status: 'blocked', isNoAccessPage: true }),
    ).toBeNull();
  });

  it('should send an allowed person away from the no-access page to home', () => {
    expect(accessRedirect({ status: 'allowed', isNoAccessPage: true })).toBe(
      '/',
    );
  });

  it('should let an allowed person stay on an app page', () => {
    expect(
      accessRedirect({
        status: 'allowed',
        isNoAccessPage: false,
      }),
    ).toBeNull();
  });
});

describe('invite paths (T-12)', () => {
  it.each(['/invite/abc_-123', '/invite/abc_-123/', '/en/invite/abc_-123'])(
    'should treat %s as public, so a signed-out visitor keeps the token',
    pathname => {
      expect(isPublicPath(pathname)).toBe(true);
    },
  );

  it('should build the invite page path from a token', () => {
    expect(invitePath('abc_-123')).toBe('/invite/abc_-123');
  });
});
