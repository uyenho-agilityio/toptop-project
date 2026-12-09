import { z } from 'zod';
import { ENTRY_ERRORS } from '@/constants';
// Imported from their files, not from '@/utils': utils/metrics imports the schemas, and
// going through the folder index would make this module load before it is ready.
import { parseDayText } from '../utils/entry-date';
import { parseVnd } from '../utils/vnd';

// The field rules shared by the manual entry form (T-40), the file import (T-37) and
// the template files (T-39). Input is the text a form or a file sends ("1.234.567",
// "2/12/2026"); output is the typed value. Failures carry a stable code (ENTRY_ERRORS).

const E = ENTRY_ERRORS;

// Text that must be present, trimmed and no longer than `max`.
export const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: E.required })
    .max(max, { error: E.tooLong });

// Text that may be blank; a blank value is stored as null.
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: E.tooLong })
    .transform(value => (value === '' ? null : value));

export type Minimum = { value: number; code: string };

export const NON_NEGATIVE: Minimum = { value: 0, code: E.nonNegative };
export const POSITIVE: Minimum = { value: 1, code: E.positive };

// Reads a number from trimmed text. Adds the issue and returns null when the text
// is not a valid number or is below the minimum.
const readNumber = (
  text: string,
  parse: (text: string) => number | null,
  invalid: string,
  min: Minimum | undefined,
  ctx: z.RefinementCtx,
): number | null => {
  const value = parse(text);
  if (value === null) {
    ctx.addIssue({ code: 'custom', message: invalid });
    return null;
  }
  if (min && value < min.value) {
    ctx.addIssue({ code: 'custom', message: min.code });
    return null;
  }
  return value;
};

const parseCount = (text: string) => (/^\d+$/.test(text) ? Number(text) : null);

// A number that must be present (the text is required).
const requiredNumber = (
  parse: (text: string) => number | null,
  invalid: string,
  min?: Minimum,
) =>
  z
    .string()
    .trim()
    .transform((text, ctx) => {
      if (text === '') {
        ctx.addIssue({ code: 'custom', message: E.required });
        return z.NEVER;
      }
      return readNumber(text, parse, invalid, min, ctx) ?? z.NEVER;
    });

// A number that may be blank; a blank value is null.
const optionalNumber = (
  parse: (text: string) => number | null,
  invalid: string,
  min?: Minimum,
) =>
  z
    .string()
    .trim()
    .transform((text, ctx) =>
      text === '' ? null : readNumber(text, parse, invalid, min, ctx),
    );

// Whole VND (Q-IMP-7). Signed amounts (fees, adjustments) have no minimum.
export const requiredVnd = (min?: Minimum) =>
  requiredNumber(parseVnd, E.wholeNumber, min);
export const optionalVnd = (min?: Minimum) =>
  optionalNumber(parseVnd, E.wholeNumber, min);

// A whole count, such as a quantity, impressions or clicks.
export const requiredCount = (min: Minimum) =>
  requiredNumber(parseCount, E.wholeNumber, min);
export const optionalCount = (min: Minimum) =>
  optionalNumber(parseCount, E.wholeNumber, min);

// A calendar day, `d/m/yyyy` or `yyyy-mm-dd`, output as `yyyy-mm-dd`.
const readDay = (text: string, ctx: z.RefinementCtx): string | null => {
  const day = parseDayText(text);
  if (day === null) {
    ctx.addIssue({ code: 'custom', message: E.invalidDay });
    return null;
  }
  return day;
};

export const dayText = () =>
  z
    .string()
    .trim()
    .transform((text, ctx) => {
      if (text === '') {
        ctx.addIssue({ code: 'custom', message: E.required });
        return z.NEVER;
      }
      return readDay(text, ctx) ?? z.NEVER;
    });

// A day that may be blank; a blank value is null.
export const optionalDay = () =>
  z
    .string()
    .trim()
    .transform((text, ctx) => (text === '' ? null : readDay(text, ctx)));
