/** The digits of a money field's text, without separators or other characters. */
export const moneyInputDigits = (raw: string) => raw.replace(/\D/g, '');

/** A money field's text grouped in thousands as the locale writes it: `440.000` (vi), `440,000` (en). */
export const groupMoneyInput = (raw: string, locale: 'en' | 'vi') => {
  const separator = locale === 'vi' ? '.' : ',';
  return moneyInputDigits(raw).replace(/\B(?=(\d{3})+(?!\d))/g, separator);
};
