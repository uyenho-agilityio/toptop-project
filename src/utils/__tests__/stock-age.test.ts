import { describe, expect, it } from 'vitest';
import { ageStock } from '../stock-age';

const TODAY = '2026-12-14';

describe('ageStock', () => {
  it('should age a receipt into the under-30 band when it is less than 30 days old', () => {
    expect(ageStock([{ day: '2026-12-01', quantity: 5 }], TODAY)).toEqual({
      under30: 5,
      from30to90: 0,
      over90: 0,
    });
  });

  it('should put a receipt of exactly 30 days into the 30-to-90 band', () => {
    expect(ageStock([{ day: '2026-11-14', quantity: 3 }], TODAY)).toEqual({
      under30: 0,
      from30to90: 3,
      over90: 0,
    });
  });

  it('should put a receipt of exactly 90 days into the 30-to-90 band', () => {
    expect(ageStock([{ day: '2026-09-15', quantity: 2 }], TODAY)).toEqual({
      under30: 0,
      from30to90: 2,
      over90: 0,
    });
  });

  it('should put a receipt older than 90 days into the over-90 band', () => {
    expect(ageStock([{ day: '2026-09-14', quantity: 4 }], TODAY)).toEqual({
      under30: 0,
      from30to90: 0,
      over90: 4,
    });
  });

  it('should count the oldest stock as sold first when an outflow comes after two receipts', () => {
    const events = [
      { day: '2026-09-01', quantity: 4 },
      { day: '2026-12-10', quantity: 6 },
      { day: '2026-12-12', quantity: -4 },
    ];

    expect(ageStock(events, TODAY)).toEqual({
      under30: 6,
      from30to90: 0,
      over90: 0,
    });
  });

  it('should keep the outflow from taking stock received after it', () => {
    const events = [
      { day: '2026-10-01', quantity: -2 },
      { day: '2026-12-01', quantity: 5 },
    ];

    expect(ageStock(events, TODAY)).toEqual({
      under30: 5,
      from30to90: 0,
      over90: 0,
    });
  });

  it('should age nothing when the outflow takes all the stock', () => {
    const events = [
      { day: '2026-09-01', quantity: 2 },
      { day: '2026-09-02', quantity: -2 },
    ];

    expect(ageStock(events, TODAY)).toEqual({
      under30: 0,
      from30to90: 0,
      over90: 0,
    });
  });

  it('should ignore an outflow larger than stock without aging anything extra', () => {
    const events = [
      { day: '2026-12-01', quantity: 1 },
      { day: '2026-12-02', quantity: -3 },
    ];

    expect(ageStock(events, TODAY)).toEqual({
      under30: 0,
      from30to90: 0,
      over90: 0,
    });
  });
});
