import { describe, expect, it } from 'vitest';
import { isPublicPath, signInPath, signInRedirect } from '../paths';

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
