// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isJobAuthorized } from '../jobs';

// The refresh job's route is called by the scheduler with a bearer secret (T-31A).
// Without the right secret the job never runs.

const SECRET = 'j'.repeat(32);

describe('isJobAuthorized', () => {
  it('should accept the bearer secret', () => {
    expect(isJobAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it('should refuse a missing header', () => {
    expect(isJobAuthorized(null, SECRET)).toBe(false);
  });

  it('should refuse a wrong secret, and a secret without the Bearer scheme', () => {
    expect(isJobAuthorized(`Bearer ${'k'.repeat(32)}`, SECRET)).toBe(false);
    expect(isJobAuthorized(SECRET, SECRET)).toBe(false);
  });

  it('should refuse a secret that is only a prefix of the right one', () => {
    expect(isJobAuthorized(`Bearer ${SECRET.slice(0, 20)}`, SECRET)).toBe(
      false,
    );
  });
});
