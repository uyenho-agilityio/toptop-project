import { httpClient } from './httpClient';

type GoogleSignInOptions = {
  /** Where Google sends the user back after a successful sign-in. */
  callbackURL: string;
  /** Where the user lands when sign-in is refused, with `?error=<code>`. */
  errorCallbackURL: string;
};

type SocialSignInResponse = { url: string; redirect: boolean };

// Starts Google sign-in through Better Auth and returns the Google page to open.
export const signInWithGoogle = async ({
  callbackURL,
  errorCallbackURL,
}: GoogleSignInOptions) => {
  const { url } = await httpClient.post<SocialSignInResponse>(
    '/api/auth/sign-in/social',
    { provider: 'google', callbackURL, errorCallbackURL },
  );
  return url;
};

// Ends the session; Better Auth clears the session cookie.
export const signOut = () => httpClient.post('/api/auth/sign-out', {});
