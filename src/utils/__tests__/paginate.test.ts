import { describe, expect, it } from 'vitest';
import { pagingFor, paginate } from '../paginate';

const rows = Array.from({ length: 20 }, (_, index) => index + 1);

describe('paginate', () => {
  it('should return the first page of rows with the range shown', () => {
    const result = paginate(rows, 1, 15);

    expect(result.rows).toHaveLength(15);
    expect(result.rows[0]).toBe(1);
    expect(result.paging).toEqual({
      page: 1,
      pageSize: 15,
      pageCount: 2,
      total: 20,
      from: 1,
      to: 15,
    });
  });

  it('should return the rest of the rows on the last page', () => {
    const result = paginate(rows, 2, 15);

    expect(result.rows).toEqual([16, 17, 18, 19, 20]);
    expect(result.paging).toMatchObject({ page: 2, from: 16, to: 20 });
  });

  it('should show the first page when the requested page is past the last one', () => {
    const result = paginate(rows, 9, 15);

    expect(result.paging).toMatchObject({ page: 1, pageCount: 2, from: 1 });
  });

  it('should show an empty list as one page with no range', () => {
    const result = paginate([], 1, 15);

    expect(result.rows).toEqual([]);
    expect(result.paging).toEqual({
      page: 1,
      pageSize: 15,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });

  it('should give the paging figures of a database page without the rows', () => {
    expect(pagingFor(42, 3, 20)).toMatchObject({
      page: 3,
      pageCount: 3,
      from: 41,
      to: 42,
    });
  });
});
