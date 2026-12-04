import 'server-only';

import { AUTHORIZATION_STATE_BYTES } from '@/constants';

// Platform secrets (T-31A, spec m2-shops-connections, Q-CON-3). Tokens are
// encrypted with AES-256-GCM under a key from `PLATFORM_TOKEN_KEY`; the stored
// text is `iv.ciphertext` in base64. The authorization state is random and only
// its SHA-256 hash is stored.

const ALGORITHM = 'AES-GCM';
const IV_BYTES = 12;

const toBase64 = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64');

const toBase64Url = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

const importKey = (keyBase64: string) =>
  crypto.subtle.importKey(
    'raw',
    Buffer.from(keyBase64, 'base64'),
    ALGORITHM,
    false,
    ['encrypt', 'decrypt'],
  );

export const encryptToken = async (
  token: string,
  keyBase64: string,
): Promise<string> => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv },
    await importKey(keyBase64),
    new TextEncoder().encode(token),
  );
  return `${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
};

// Throws when the value was changed, or when it was encrypted with another key.
export const decryptToken = async (
  stored: string,
  keyBase64: string,
): Promise<string> => {
  const [ivPart, cipherPart] = stored.split('.');
  if (!ivPart || !cipherPart) throw new Error('Stored token is malformed');
  const plain = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: Buffer.from(ivPart, 'base64') },
    await importKey(keyBase64),
    Buffer.from(cipherPart, 'base64'),
  );
  return new TextDecoder().decode(plain);
};

// A new one-time authorization state: random, base64url, 32 bytes (spec, OAuth).
export const createAuthorizationState = (): string =>
  toBase64Url(
    crypto.getRandomValues(new Uint8Array(AUTHORIZATION_STATE_BYTES)),
  );

// The value stored in the database for a state: its SHA-256 in hex.
export const hashAuthorizationState = async (
  state: string,
): Promise<string> => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(state),
  );
  return Buffer.from(digest).toString('hex');
};
