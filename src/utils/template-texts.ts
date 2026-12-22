import { TEMPLATE_COLUMN_KEYS, TEMPLATE_FORMATS } from '@/constants';
import type { TemplateTexts } from './template-files';

type Translate = (key: string, values?: Record<string, string>) => string;

// The texts of the templates in the active language. A format text keeps its `{max}`
// placeholder: it is passed as a value, so the message reads through unchanged and
// `formatTextOf` fills in each column's limit.
export const templateTextsOf = (t: Translate): TemplateTexts => ({
  columns: Object.fromEntries(
    TEMPLATE_COLUMN_KEYS.map(key => [
      key,
      {
        header: t(`columns.${key}.header`),
        meaning: t(`columns.${key}.meaning`),
      },
    ]),
  ) as TemplateTexts['columns'],
  formats: Object.fromEntries(
    TEMPLATE_FORMATS.map(format => [
      format,
      t(`formats.${format}`, { max: '{max}' }),
    ]),
  ) as TemplateTexts['formats'],
  guide: {
    column: t('guide.column'),
    required: t('guide.required'),
    format: t('guide.format'),
    meaning: t('guide.meaning'),
  },
  yes: t('yes'),
  no: t('no'),
});
