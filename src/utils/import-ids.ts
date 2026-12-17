import { IMPORT_ROW_ERRORS, type ImportRowErrorCode } from '@/constants';

// The check of an ID column that is read as text (T-147, spec Q-IMP-11). Excel turns a
// long digit string into scientific notation, so that text is refused as scientificId;
// any other text that is not all digits is refused as notDigits. A blank cell is not
// checked here: the required check of each file reports it.

const SCIENTIFIC_ID = /^[+-]?\d+([.,]\d+)?e[+-]?\d+$/i;
const DIGITS_ID = /^\d+$/;

// The reason an ID cell is refused for, or null when it is all digits or blank.
export const idReasonOf = (text: string): ImportRowErrorCode | null => {
  const id = text.trim();
  if (id === '') return null;
  if (SCIENTIFIC_ID.test(id)) return IMPORT_ROW_ERRORS.scientificId;
  if (!DIGITS_ID.test(id)) return IMPORT_ROW_ERRORS.notDigits;
  return null;
};
