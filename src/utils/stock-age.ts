import { STOCK_AGE_BAND_DAYS } from '@/constants';

// Stock age (T-75, spec m3-inventory Q-ANL-2). Stock-in and outflow lines of one item, in
// effective-day order; each outflow takes the oldest stock first (FIFO). What is left is
// grouped by its age in days: under 30, 30 to 90 (both included), over 90.

export type StockEvent = {
  /** The effective day, `yyyy-mm-dd`. */
  day: string;
  /** Positive for stock in, negative for stock out, in stock units. */
  quantity: number;
};

export type StockAge = {
  under30: number;
  from30to90: number;
  over90: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

const bandOf = (ageDays: number): keyof StockAge => {
  const [youngLimit, middleLimit] = STOCK_AGE_BAND_DAYS;
  if (ageDays < youngLimit) return 'under30';
  if (ageDays <= middleLimit) return 'from30to90';
  return 'over90';
};

// Stock in is applied before stock out on the same day, so a same-day sale can use it.
const inOrder = (events: readonly StockEvent[]) =>
  [...events].sort((a, b) => {
    const byDay = dayNumber(a.day) - dayNumber(b.day);
    if (byDay !== 0) return byDay;
    return Number(b.quantity > 0) - Number(a.quantity > 0);
  });

export const ageStock = (
  events: readonly StockEvent[],
  today: string,
): StockAge => {
  const layers: { day: string; quantity: number }[] = [];

  inOrder(events).forEach(event => {
    if (event.quantity > 0) {
      layers.push({ day: event.day, quantity: event.quantity });
      return;
    }
    let toTake = -event.quantity;
    layers.forEach(layer => {
      if (toTake === 0 || layer.quantity === 0) return;
      const taken = Math.min(toTake, layer.quantity);
      layer.quantity -= taken;
      toTake -= taken;
    });
  });

  const bands: StockAge = { under30: 0, from30to90: 0, over90: 0 };
  layers.forEach(layer => {
    if (layer.quantity === 0) return;
    const ageDays = dayNumber(today) - dayNumber(layer.day);
    bands[bandOf(ageDays)] += layer.quantity;
  });
  return bands;
};
