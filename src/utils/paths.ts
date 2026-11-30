import { LOCALES, SIGN_IN_PATH } from '@/constants';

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
