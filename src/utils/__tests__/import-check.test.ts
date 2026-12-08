import { describe, expect, it } from 'vitest';
import { buildCheck, problemsFromIssues } from '../import-check';

// The all-or-nothing result of a file (spec Q-IMP-3): every problem is kept, with
// its row, column and reason, so the Admin fixes the whole file at once.
describe('buildCheck', () => {
  it('should pass a file with no problem', () => {
    expect(buildCheck([])).toEqual({ ok: true });
  });

  it('should refuse a file and keep every problem', () => {
    const problems = [
      { row: 14, column: 'quantity', reason: 'wholeNumber' as const },
      { row: 2, column: 'status', reason: 'invalidStatus' as const },
    ];
    expect(buildCheck(problems)).toEqual({
      ok: false,
      problems: [problems[1], problems[0]],
    });
  });

  it('should list the problems in row order and keep the order within a row', () => {
    const problems = [
      { row: 9, column: 'sku', reason: 'required' as const },
      { row: 3, column: 'quantity', reason: 'positive' as const },
      { row: 9, column: 'quantity', reason: 'wholeNumber' as const },
    ];
    expect(buildCheck(problems)).toEqual({
      ok: false,
      problems: [problems[1], problems[0], problems[2]],
    });
  });
});

describe('problemsFromIssues', () => {
  it('should give no problem for a row with no issue', () => {
    expect(problemsFromIssues(4, [])).toEqual([]);
  });

  it('should keep every issue of a row with its column and reason', () => {
    const issues = [
      { path: ['quantity'], message: 'wholeNumber' },
      { path: ['lines', 1, 'sku'], message: 'required' },
    ];
    expect(problemsFromIssues(3, issues)).toEqual([
      { row: 3, column: 'quantity', reason: 'wholeNumber' },
      { row: 3, column: 'lines.1.sku', reason: 'required' },
    ]);
  });
});
