// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIKTOK_ORDERS_FORMAT } from '@/constants';
import { checkOrderRows, readImportRows } from '@/utils';

// The whole read-and-check path on the fake orders fixture (spec Q-IMP-3, Q-IMP-6,
// Q-DUP-2). The fixture is fake: it has the platform's column names and invented values.
const fixture = readFileSync(
  resolve(
    process.cwd(),
    'src/server/__tests__/fixtures/tiktok-orders.fake.csv',
  ),
  'utf-8',
);

describe('TikTok Shop orders fixture', () => {
  it('should read its three data rows, skipping the description row', () => {
    const result = readImportRows(fixture, TIKTOK_ORDERS_FORMAT);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map(row => row.row)).toEqual([3, 4, 5]);
  });

  it('should pass every row check', () => {
    const result = readImportRows(fixture, TIKTOK_ORDERS_FORMAT);
    if (!result.ok) throw new Error('the fixture must read');

    expect(checkOrderRows(result.rows)).toEqual({ ok: true });
  });

  it('should refuse the file when a line is repeated, naming both rows', () => {
    const lines = fixture.trimEnd().split('\n');
    const repeated = [...lines, lines[2]].join('\n');
    const result = readImportRows(repeated, TIKTOK_ORDERS_FORMAT);
    if (!result.ok) throw new Error('the fixture must read');

    expect(checkOrderRows(result.rows)).toEqual({
      ok: false,
      problems: [
        { row: 6, column: 'Order ID', reason: 'duplicateKey', related: 3 },
      ],
    });
  });
});
