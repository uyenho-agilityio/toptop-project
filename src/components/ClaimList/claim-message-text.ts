import vi from '../../i18n/messages/vi.json';

// The claim message is always written in Vietnamese (T-143, Q-CLM-7), whatever the screen language.
// Its wording lives in src/i18n/messages/vi.json under ClaimMessage; `{name}` is replaced by the
// value of that field.
type Messages = Record<string, unknown>;

const lookup = (path: string): string => {
  const found = path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Messages | undefined)?.[key],
      (vi as Messages).ClaimMessage,
    );
  return typeof found === 'string' ? found : path;
};

export const translateClaimMessage = (
  key: string,
  values: Record<string, string> = {},
): string =>
  Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, value),
    lookup(key),
  );
