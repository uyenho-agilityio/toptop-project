// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  createAuthorizationState,
  decryptToken,
  encryptToken,
  hashAuthorizationState,
} from '../secrets';

// Token encryption and the authorization `state` (T-31A, Q-CON-3, OAuth rules).

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 9).toString('base64');
const TOKEN = 'tt-access-plain-token-123';

describe('encryptToken and decryptToken', () => {
  it('should store a value that is not the plain token', async () => {
    const stored = await encryptToken(TOKEN, KEY);
    expect(stored).not.toContain(TOKEN);
  });

  it('should decrypt the stored value back to the token', async () => {
    const stored = await encryptToken(TOKEN, KEY);
    await expect(decryptToken(stored, KEY)).resolves.toBe(TOKEN);
  });

  it('should give a different value each time, so equal tokens do not look alike', async () => {
    const first = await encryptToken(TOKEN, KEY);
    const second = await encryptToken(TOKEN, KEY);
    expect(first).not.toBe(second);
  });

  it('should refuse to decrypt with another key (key rotation shows as expired)', async () => {
    const stored = await encryptToken(TOKEN, KEY);
    await expect(decryptToken(stored, OTHER_KEY)).rejects.toThrow();
  });

  it('should refuse a value that was changed after it was stored', async () => {
    const stored = await encryptToken(TOKEN, KEY);
    // Change the second-last character to one it is not already, so the value
    // always differs. The ciphertext is random, so the old choice was flaky.
    const index = stored.length - 2;
    const replacement = stored[index] === 'A' ? 'B' : 'A';
    const tampered = `${stored.slice(0, index)}${replacement}${stored.slice(index + 1)}`;
    await expect(decryptToken(tampered, KEY)).rejects.toThrow();
  });
});

describe('createAuthorizationState', () => {
  it('should create a random state of at least 32 bytes in base64url', () => {
    const state = createAuthorizationState();
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('should create a different state each time', () => {
    expect(createAuthorizationState()).not.toBe(createAuthorizationState());
  });
});

describe('hashAuthorizationState', () => {
  it('should hash a state to the same value every time, in hex SHA-256', async () => {
    const hash = await hashAuthorizationState('abc');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    await expect(hashAuthorizationState('abc')).resolves.toBe(hash);
  });

  it('should not contain the state itself', async () => {
    const state = createAuthorizationState();
    expect(await hashAuthorizationState(state)).not.toContain(state);
  });
});
