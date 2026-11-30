import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// "Every module reads from the engine and does not recalculate" (T-25).
// The valid-order rule lives only in `src/utils/metrics.ts`: no other source
// file compares an order status with `cancelled` or `returned`.

const SRC = join(__dirname, '..', '..');
const ENGINE = 'utils/metrics.ts';
// A comparison, a `switch` case or a list lookup on either status.
const STATUS_CHECK =
  /(===|!==)\s*['"](cancelled|returned)['"]|['"](cancelled|returned)['"]\s*(===|!==)|case\s+['"](cancelled|returned)['"]|\.includes\(\s*['"](cancelled|returned)['"]/;

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' ? [] : sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });

describe('metrics engine is the only place that applies the valid-order rule', () => {
  it('should find the rule in the engine', () => {
    expect(readFileSync(join(SRC, ENGINE), 'utf8')).toMatch(STATUS_CHECK);
  });

  it('should find it nowhere else in src', () => {
    const others = sourceFiles(SRC)
      .map(path => relative(SRC, path))
      .filter(path => path !== ENGINE)
      .filter(path => STATUS_CHECK.test(readFileSync(join(SRC, path), 'utf8')));
    expect(others).toEqual([]);
  });
});
