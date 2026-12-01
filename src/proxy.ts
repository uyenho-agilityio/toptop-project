import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n';
import { signInRedirect } from '@/utils';

const intl = createMiddleware(routing);

// A request with no session cookie goes to the sign-in page before any page
// renders. This only looks at the cookie; pages still check the session on
// the server.
const proxy = (request: NextRequest) => {
  const target = signInRedirect({
    pathname: request.nextUrl.pathname,
    isSignedIn: Boolean(getSessionCookie(request)),
  });
  if (target) return NextResponse.redirect(new URL(target, request.url));
  return intl(request);
};

export default proxy;

export const config = {
  // Skip API routes, Next.js internals and static files.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
