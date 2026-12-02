import { httpClient } from './httpClient';

// Signs in as a sample account through the dev-only account picker (T-134).
// Resolves when the session cookie is set; fails with HttpError (404) when the
// picker is disabled.
export const signInAsSampleAccount = async (email: string) => {
  await httpClient.post('/api/auth/dev/sign-in', { email });
};
