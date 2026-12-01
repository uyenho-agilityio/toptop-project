import { LOCALES, NO_ACCESS_PATH, SIGN_IN_PATH } from '@/constants';
import type { AccessStatus } from '@/types';

// Pages a signed-out visitor may open: only the sign-in page, in each locale.
export const isPublicPath = (pathname: string) => {
  const [, locale, ...rest] = pathname.replace(/\/+$/, '').split('/');
  return (
    (LOCALES as readonly string[]).includes(locale) &&
    `/${rest.join('/')}` === SIGN_IN_PATH
  );
};

export const signInPath = (locale: string) => `/${locale}${SIGN_IN_PATH}`;

type SignInRedirectInput = {
  pathname: string;
  locale: string;
  isSignedIn: boolean;
};

// Where to send a request before its page renders: the sign-in page for a
// signed-out visitor of any other page, otherwise nowhere (`null`).
export const signInRedirect = ({
  pathname,
  locale,
  isSignedIn,
}: SignInRedirectInput) =>
  isSignedIn || isPublicPath(pathname) ? null : signInPath(locale);

export const noAccessPath = (locale: string) => `/${locale}${NO_ACCESS_PATH}`;

type AccessRedirectInput = {
  status: AccessStatus;
  locale: string;
  /** True when the page being rendered is the no-access page itself. */
  isNoAccessPage: boolean;
};

// Where a page sends a request after the server checks access (T-10), or
// nowhere (`null`): signed out -> sign-in, blocked -> the no-access page,
// allowed on the no-access page -> home.
export const accessRedirect = ({
  status,
  locale,
  isNoAccessPage,
}: AccessRedirectInput) => {
  if (status === 'signed_out') return signInPath(locale);
  if (status === 'blocked') return isNoAccessPage ? null : noAccessPath(locale);
  return isNoAccessPage ? `/${locale}` : null;
};
