import { LOCALES, SIGN_IN_PATH } from '@/constants';

// The language is a stored setting, not part of the URL (spec Q-I18N-4).

// Pages a signed-out visitor may open: only the sign-in page. The language
// switch passes through `/{locale}/sign-in`, which the next-intl middleware
// then redirects to `/sign-in` with the query kept.
export const isPublicPath = (pathname: string) => {
  const path = pathname.replace(/\/+$/, '');
  return (
    path === SIGN_IN_PATH ||
    LOCALES.some(locale => path === `/${locale}${SIGN_IN_PATH}`)
  );
};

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
