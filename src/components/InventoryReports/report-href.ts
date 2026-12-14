import type { ReportSection } from '@/constants';
import type { MovementFilter } from '@/types';

// The address of a report section with its filters (T-75). Blank filters are left out, so the
// links stay short and the schema reads the same values back.
export const reportHref = (
  section: ReportSection,
  filter: Partial<MovementFilter> = {},
  windowDays?: number,
) => {
  const params = new URLSearchParams({ view: 'reports', section });
  if (windowDays) params.set('slow', String(windowDays));
  if (filter.type) params.set('type', filter.type);
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.q) params.set('q', filter.q);
  if (filter.page && filter.page > 1) params.set('page', String(filter.page));
  return `/inventory?${params.toString()}`;
};
