// Repeat-buyer key (T-149, spec m4-customers Q-CUS-1): HMAC-SHA256 over the business id,
// platform and buyer username. The username is trimmed, never lowercased. The secret is a
// parameter, so this file reads no environment.

const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

const toHex = (bytes: ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

export const buyerKeyOf = async (
  secret: string,
  input: { businessId: string; platform: string; username: string },
): Promise<string | null> => {
  const username = input.username.trim();
  if (username === '') return null;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    ALGORITHM,
    false,
    ['sign'],
  );
  const message = JSON.stringify([input.businessId, input.platform, username]);
  const signature = await crypto.subtle.sign(
    ALGORITHM.name,
    key,
    new TextEncoder().encode(message),
  );
  return toHex(signature);
};
