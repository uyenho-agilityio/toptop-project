import type { ImportCheck, ImportProblem } from '@/types';

// The all-or-nothing result of a file (spec Q-IMP-3). A file with any problem is
// refused whole, so the problems are returned in row order, keeping the order of
// the columns within a row, and nothing is written.

// The result of a check over a list of problems: passed when the list is empty.
export const buildCheck = (problems: ImportProblem[]): ImportCheck => {
  if (problems.length === 0) return { ok: true };
  const sorted = problems
    .map((problem, index) => ({ problem, index }))
    .sort((a, b) => a.problem.row - b.problem.row || a.index - b.index)
    .map(({ problem }) => problem);
  return { ok: false, problems: sorted };
};

// The problems a schema reports for one row. Each issue keeps its own column (the
// path of the field, joined with dots) and its reason (the schema's code), so no
// issue is dropped after the first.
export const problemsFromIssues = (
  row: number,
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): ImportProblem[] =>
  issues.map(issue => ({
    row,
    column: issue.path.map(String).join('.'),
    reason: issue.message as ImportProblem['reason'],
  }));
