import { PROVINCE_UNITS } from '@/constants';

// Lower case, no accents, "đ" as "d", single spaces, no spaces around hyphens.
const normalizeName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

// The prefixes the order file or a person may add in front of a province name.
const stripPrefix = (name: string) =>
  name.replace(/^(tp\.?|thanh pho|tinh)\s+/, '');

const UNIT_BY_NAME = new Map<string, string>(
  PROVINCE_UNITS.flatMap(({ unit, former }) =>
    [unit, ...former].map(
      name => [stripPrefix(normalizeName(name)), unit] as const,
    ),
  ),
);

// The unit a recipient province belongs to, matched ignoring case, accents, spacing and the
// Tỉnh, Thành phố and TP. prefixes. A name not in the table is returned as written.
export const toProvinceUnit = (name: string) =>
  UNIT_BY_NAME.get(stripPrefix(normalizeName(name))) ?? name;
