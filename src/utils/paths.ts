import {
  INVITE_PATH,
  LOCALES,
  NO_ACCESS_PATH,
  SIGN_IN_PATH,
} from '@/constants';
import type { AccessStatus } from '@/types';

// The language is a stored setting, not part of the URL (spec Q-I18N-4).

// Pages a signed-out visitor may open: only the sign-in page. The language
// switch passes through `/{locale}/sign-in`, which the next-intl middleware
// then redirects to `/sign-in` with the query kept.
const INVITE_PATTERN = new RegExp(
  `^(/(${LOCALES.join('|')}))?${INVITE_PATH}/[A-Za-z0-9_-]+$`,
);

export const isPublicPath = (pathname: string) => {
  const path = pathname.replace(/\/+$/, '');
  return (
    path === SIGN_IN_PATH ||
    LOCALES.some(locale => path === `/${locale}${SIGN_IN_PATH}`) ||
    INVITE_PATTERN.test(path)
  );
};

// The invitation page for a token (T-12). Only the token's characters are used.
export const invitePath = (token: string) => `${INVITE_PATH}/${token}`;

export const signInPath = () => SIGN_IN_PATH;

type SignInRedirectInput = {
  pathname: string;
  isSignedIn: boolean;
};

// Where to send a request before its page renders: the sign-in page for a
// signed-out visitor of any other page, otherwise nowhere (`null`).
export const signInRedirect = ({
  pathname,
  isSignedIn,
}: SignInRedirectInput) =>
  isSignedIn || isPublicPath(pathname) ? null : signInPath();

export const noAccessPath = () => NO_ACCESS_PATH;

type AccessRedirectInput = {
  status: AccessStatus;
  /** True when the page being rendered is the no-access page itself. */
  isNoAccessPage: boolean;
};

// Where a page sends a request after the server checks access (T-10), or
// nowhere (`null`): signed out -> sign-in, blocked -> the no-access page,
// allowed on the no-access page -> home.
export const accessRedirect = ({
  status,
  isNoAccessPage,
}: AccessRedirectInput) => {
  if (status === 'signed_out') return signInPath();
  if (status === 'blocked') return isNoAccessPage ? null : noAccessPath();
  return isNoAccessPage ? '/' : null;
};
