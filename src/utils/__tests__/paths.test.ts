import { describe, expect, it } from 'vitest';
import {
  accessRedirect,
  isPublicPath,
  noAccessPath,
  signInPath,
  signInRedirect,
} from '../paths';

describe('isPublicPath', () => {
  it.each(['/en/sign-in', '/vi/sign-in', '/en/sign-in/'])(
    'should treat %s as public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(true);
    },
  );

  it.each(['/', '/en', '/vi', '/en/sales', '/en/sign-in-later', '/fr/sign-in'])(
    'should treat %s as not public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(false);
    },
  );
});

describe('signInPath', () => {
  it('should prefix the sign-in page with the locale', () => {
    expect(signInPath('vi')).toBe('/vi/sign-in');
  });
});

describe('signInRedirect', () => {
  it('should send a signed-out visitor of a page to the sign-in page', () => {
    expect(
      signInRedirect({ pathname: '/en', locale: 'en', isSignedIn: false }),
    ).toBe('/en/sign-in');
    expect(
      signInRedirect({
        pathname: '/vi/sales',
        locale: 'vi',
        isSignedIn: false,
      }),
    ).toBe('/vi/sign-in');
  });

  it('should let a signed-in visitor through', () => {
    expect(
      signInRedirect({ pathname: '/en', locale: 'en', isSignedIn: true }),
    ).toBeNull();
  });

  it('should never redirect the sign-in page itself', () => {
    expect(
      signInRedirect({
        pathname: '/en/sign-in',
        locale: 'en',
        isSignedIn: false,
      }),
    ).toBeNull();
  });
});

describe('noAccessPath', () => {
  it('should prefix the no-access page with the locale', () => {
    expect(noAccessPath('vi')).toBe('/vi/no-access');
  });
});

describe('accessRedirect', () => {
  it('should send a signed-out person to the sign-in page', () => {
    expect(
      accessRedirect({
        status: 'signed_out',
        locale: 'en',
        isNoAccessPage: false,
      }),
    ).toBe('/en/sign-in');
  });

  it('should send a blocked person to the no-access page', () => {
    expect(
      accessRedirect({
        status: 'blocked',
        locale: 'vi',
        isNoAccessPage: false,
      }),
    ).toBe('/vi/no-access');
  });

  it('should keep a blocked person on the no-access page', () => {
    expect(
      accessRedirect({ status: 'blocked', locale: 'en', isNoAccessPage: true }),
    ).toBeNull();
  });

  it('should send an allowed person away from the no-access page to home', () => {
    expect(
      accessRedirect({ status: 'allowed', locale: 'vi', isNoAccessPage: true }),
    ).toBe('/vi');
  });

  it('should let an allowed person stay on an app page', () => {
    expect(
      accessRedirect({
        status: 'allowed',
        locale: 'en',
        isNoAccessPage: false,
      }),
    ).toBeNull();
  });
});
