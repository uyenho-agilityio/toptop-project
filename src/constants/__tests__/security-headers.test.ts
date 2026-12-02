import { describe, expect, it } from 'vitest';
import { SECURITY_HEADERS } from '../security-headers';

describe('SECURITY_HEADERS', () => {
  it('should send the four basic security headers with their exact values (Q-SEC-7)', () => {
    expect(SECURITY_HEADERS).toEqual([
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    ]);
  });
});
