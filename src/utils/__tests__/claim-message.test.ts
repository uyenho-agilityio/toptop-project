import { describe, expect, it } from 'vitest';
import { buildClaimMessage, type ClaimMessageOrder } from '../claim-message';

// The claim message (T-143, spec m4-sales Q-CLM-7). Built from the order's own data only; a
// field with no value is left out, never guessed. The wording comes from a translator.

const text = (key: string, values: Record<string, string> = {}): string =>
  `${key}${Object.values(values).length ? ` ${Object.values(values).join('|')}` : ''}`;

const ORDER: ClaimMessageOrder = {
  orderId: '5800000000001',
  shopName: 'Shop A',
  date: '2026-12-08',
  value: '350.000 ₫',
  reason: 'package delivery failed',
  netShippingLoss: '22.000 ₫',
};

describe('buildClaimMessage', () => {
  it('should write each field of a failed delivery claim', () => {
    const message = buildClaimMessage('failed_delivery', ORDER, text);

    expect(message).toBe(
      [
        'claim.failed_delivery.title',
        'claim.line.orderId 5800000000001',
        'claim.line.shop Shop A',
        'claim.line.date 2026-12-08',
        'claim.line.value 350.000 ₫',
        'claim.line.reason package delivery failed',
        'claim.line.netShippingLoss 22.000 ₫',
      ].join('\n'),
    );
  });

  it('should leave out a field with no value', () => {
    const message = buildClaimMessage(
      'return_refund',
      { ...ORDER, reason: null, netShippingLoss: null },
      text,
    );

    expect(message).not.toContain('claim.line.reason');
    expect(message).not.toContain('claim.line.netShippingLoss');
    expect(message).toContain('claim.line.orderId 5800000000001');
  });

  it('should never write a buyer field', () => {
    const message = buildClaimMessage('return_refund', ORDER, text);

    expect(message.toLowerCase()).not.toMatch(/buyer|khách|recipient|phone/);
  });
});
