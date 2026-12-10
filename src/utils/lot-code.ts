import {
  LOT_CODE_ALPHABET,
  LOT_CODE_PREFIX,
  LOT_CODE_SUFFIX_LENGTH,
} from '@/constants';

// The generated lot code for a lot whose code was left empty (T-67, Q-TRK-2). The date is
// the receiving day as `yyyy-mm-dd`; `random` returns a number in [0, 1) and is passed in
// so tests can fix it.
export const generateLotCode = (
  receivedOn: string,
  random: () => number = Math.random,
): string => {
  const yymmdd =
    receivedOn.slice(2, 4) + receivedOn.slice(5, 7) + receivedOn.slice(8, 10);
  let suffix = '';
  for (let index = 0; index < LOT_CODE_SUFFIX_LENGTH; index += 1) {
    const position = Math.min(
      Math.floor(random() * LOT_CODE_ALPHABET.length),
      LOT_CODE_ALPHABET.length - 1,
    );
    suffix += LOT_CODE_ALPHABET[position];
  }
  return `${LOT_CODE_PREFIX}-${yymmdd}-${suffix}`;
};
