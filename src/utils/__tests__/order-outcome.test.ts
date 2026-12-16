import { describe, expect, it } from 'vitest';
import { classifyOrderOutcome, classifyPaymentMethod } from '../order-outcome';

// The outcome of a cancelled or returned order, by the first rule that matches
// (spec m4-sales.md, "Classification rules"). The inputs are the file wordings as
// they are stored in `raw`, so a blank or whitespace-only cell counts as empty.
describe('classifyOrderOutcome', () => {
  const cancelled = {
    status: 'cancelled',
    cancelReturnType: 'Cancel',
    cancelBy: 'User',
    cancelReason: '',
    shippedTime: '',
  };

  it('should classify a return or refund type as return_refund', () => {
    expect(
      classifyOrderOutcome({
        status: 'completed',
        cancelReturnType: 'Return/Refund',
        cancelBy: '',
        cancelReason: '',
        shippedTime: '2026-11-02',
      }),
    ).toBe('return_refund');
  });

  it('should classify a cancelled order with a shipped time as failed_delivery', () => {
    expect(
      classifyOrderOutcome({
        status: 'cancelled',
        cancelReturnType: 'Cancel',
        cancelBy: 'System',
        cancelReason: 'Giao gói hàng thất bại',
        shippedTime: '2026-11-02',
      }),
    ).toBe('failed_delivery');
  });

  it('should classify a cancel by the buyer as buyer_cancel', () => {
    expect(classifyOrderOutcome(cancelled)).toBe('buyer_cancel');
  });

  it('should classify a cancel by the seller as seller_cancel', () => {
    expect(classifyOrderOutcome({ ...cancelled, cancelBy: 'Seller' })).toBe(
      'seller_cancel',
    );
  });

  it('should classify a system cancel for late payment as buyer_cancel', () => {
    expect(
      classifyOrderOutcome({
        ...cancelled,
        cancelBy: 'System',
        cancelReason: 'Khách hàng trễ hạn thanh toán',
      }),
    ).toBe('buyer_cancel');
  });

  it('should classify a system cancel with a reason not in the rules as unclassified', () => {
    expect(
      classifyOrderOutcome({
        ...cancelled,
        cancelBy: 'System',
        cancelReason: 'Lý do chưa biết',
      }),
    ).toBe('unclassified');
  });

  it('should classify a cancelled order whose cancel by is unknown as unclassified', () => {
    expect(classifyOrderOutcome({ ...cancelled, cancelBy: 'Warehouse' })).toBe(
      'unclassified',
    );
  });

  it('should classify a cancelled order with a blank cancel type as unclassified', () => {
    expect(classifyOrderOutcome({ ...cancelled, cancelReturnType: '  ' })).toBe(
      'unclassified',
    );
  });

  it('should treat a whitespace-only shipped time as not shipped', () => {
    expect(
      classifyOrderOutcome({
        ...cancelled,
        shippedTime: '\t',
        cancelBy: 'User',
      }),
    ).toBe('buyer_cancel');
  });

  it('should classify a returned status with no return type as unclassified', () => {
    expect(
      classifyOrderOutcome({
        status: 'returned',
        cancelReturnType: '',
        cancelBy: '',
        cancelReason: '',
        shippedTime: '',
      }),
    ).toBe('unclassified');
  });

  it('should classify an order that is not cancelled or returned as valid', () => {
    expect(
      classifyOrderOutcome({
        status: 'completed',
        cancelReturnType: '',
        cancelBy: '',
        cancelReason: '',
        shippedTime: '2026-11-02',
      }),
    ).toBe('valid');
  });
});

// The payment wording of the TikTok Shop file: COD is the cash-on-delivery value,
// any other non-empty wording is Prepaid, an empty one is Unknown (spec Q-OUT-6).
describe('classifyPaymentMethod', () => {
  it('should classify the cash-on-delivery wording as cod', () => {
    expect(classifyPaymentMethod('Thanh toán khi giao hàng')).toBe('cod');
  });

  it('should classify another non-empty wording as prepaid', () => {
    expect(classifyPaymentMethod('VNPAY')).toBe('prepaid');
  });

  it('should classify a blank wording as unknown', () => {
    expect(classifyPaymentMethod('   ')).toBe('unknown');
  });
});
