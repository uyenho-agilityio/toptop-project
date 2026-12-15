import {
  SERIAL_MAX_LENGTH,
  SERIAL_PATTERN,
  SERIAL_RANGE_MAX,
  SERIAL_RANGE_PATTERN,
} from '@/constants';

export type SerialEntryCheck =
  | { ok: true }
  | {
      ok: false;
      reason: 'serial_count_mismatch' | 'serial_repeated' | 'serial_invalid';
    };

export const parseSerialList = (
  text: string,
): { serials: string[]; repeated: string[] } => {
  const serials = text
    .split(/[\n\r,\s]+/)
    .map(piece => piece.trim())
    .filter(piece => piece.length > 0);
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const serial of serials) {
    if (seen.has(serial)) repeated.add(serial);
    seen.add(serial);
  }
  return { serials, repeated: [...repeated] };
};

// A range is numeric only (IMEI-style), both ends the same length, first not after last,
// and at most SERIAL_RANGE_MAX serials. Errors carry a reason code.
export const parseSerialRange = (first: string, last: string): string[] => {
  if (!SERIAL_RANGE_PATTERN.test(first) || !SERIAL_RANGE_PATTERN.test(last))
    throw new Error('serial_range_digits');
  if (first.length !== last.length) throw new Error('serial_range_length');
  const start = BigInt(first);
  const end = BigInt(last);
  if (start > end) throw new Error('serial_range_order');
  if (end - start + BigInt(1) > BigInt(SERIAL_RANGE_MAX))
    throw new Error('serial_range_too_big');

  const serials: string[] = [];
  for (let value = start; value <= end; value += BigInt(1))
    serials.push(value.toString().padStart(first.length, '0'));
  return serials;
};

// The count must equal the quantity, no serial may repeat, and each serial is letters,
// digits or dashes within the length limit.
export const checkSerialEntry = (
  serials: string[],
  quantity: number,
): SerialEntryCheck => {
  if (serials.length !== quantity)
    return { ok: false, reason: 'serial_count_mismatch' };
  if (new Set(serials).size !== serials.length)
    return { ok: false, reason: 'serial_repeated' };
  const invalid = serials.some(
    serial => serial.length > SERIAL_MAX_LENGTH || !SERIAL_PATTERN.test(serial),
  );
  if (invalid) return { ok: false, reason: 'serial_invalid' };
  return { ok: true };
};
