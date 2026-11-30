import { describe, expect, it } from 'vitest';
import { isPublicPath, signInPath, signInRedirect } from '../paths';

describe('isPublicPath', () => {
  it.each(['/en/sign-in', '/vi/sign-in', '/en/sign-in/'])(
    '%s is public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(true);
    },
  );

  it.each(['/', '/en', '/vi', '/en/sales', '/en/sign-in-later', '/fr/sign-in'])(
    '%s is not public',
    pathname => {
      expect(isPublicPath(pathname)).toBe(false);
    },
  );
});

describe('signInPath', () => {
  it('prefixes the sign-in page with the locale', () => {
    expect(signInPath('vi')).toBe('/vi/sign-in');
  });
});

describe('signInRedirect', () => {
  it('sends a signed-out visitor of a page to the sign-in page', () => {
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

  it('lets a signed-in visitor through', () => {
    expect(
      signInRedirect({ pathname: '/en', locale: 'en', isSignedIn: true }),
    ).toBeNull();
  });

  it('never redirects the sign-in page itself', () => {
    expect(
      signInRedirect({
        pathname: '/en/sign-in',
        locale: 'en',
        isSignedIn: false,
      }),
    ).toBeNull();
  });
});
