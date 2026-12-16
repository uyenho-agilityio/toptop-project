// The order list keeps its search, filters, sort and page in the URL (T-54). A change
// writes only the params it names and drops the page, so a new filter starts on page 1.
export const orderListHref = (
  pathname: string,
  current: URLSearchParams,
  changes: Record<string, string | undefined>,
) => {
  const next = new URLSearchParams(current.toString());
  next.delete('page');
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return query === '' ? pathname : `${pathname}?${query}`;
};
