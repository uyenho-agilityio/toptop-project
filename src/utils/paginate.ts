import type { InventoryPaging } from '@/types';

// Pagination of the list tables (see the list-pagination rule). A page past the last one
// shows the first page, as the footer then reads. The figures of the footer are computed
// from the total alone, so a database page and an in-memory page read the same.

// The paging figures for a total, a requested page and a page size.
export const pagingFor = (
  total: number,
  requestedPage: number,
  pageSize: number,
): InventoryPaging => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = requestedPage <= pageCount ? Math.max(1, requestedPage) : 1;
  const offset = (page - 1) * pageSize;
  return {
    page,
    pageSize,
    pageCount,
    total,
    from: total === 0 ? 0 : offset + 1,
    to: total === 0 ? 0 : Math.min(total, offset + pageSize),
  };
};

// The rows of the page, and its paging figures, from a list already in memory.
export const paginate = <T>(
  rows: readonly T[],
  requestedPage: number,
  pageSize: number,
): { rows: T[]; paging: InventoryPaging } => {
  const paging = pagingFor(rows.length, requestedPage, pageSize);
  const offset = (paging.page - 1) * pageSize;
  return {
    rows: rows.slice(offset, offset + pageSize),
    paging,
  };
};
