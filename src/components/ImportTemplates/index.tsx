'use client';

import { useTranslations } from 'next-intl';
import { useCallback, type MouseEvent } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import {
  TEMPLATE_COLUMN_KEYS,
  TEMPLATE_FILE_NAMES,
  TEMPLATE_FORMATS,
  TEMPLATE_KINDS,
  type TemplateKind,
} from '@/constants';
import { templateCsv, templateWorkbook, type TemplateTexts } from '@/utils';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Translate = (key: string, values?: Record<string, string>) => string;

// The texts of the templates in the active language. A format text keeps its `{max}`
// placeholder: it is passed as a value, so the message reads through unchanged and
// `formatTextOf` fills in each column's limit.
const templateTextsOf = (t: Translate): TemplateTexts => ({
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

const isTemplateKind = (value: string | undefined): value is TemplateKind =>
  TEMPLATE_KINDS.some(kind => kind === value);

// Saves a file the browser made, under the given name.
const saveFile = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

// The template files on the import page (T-39, spec m3-catalog, Q-TPL-2): empty CSV and
// .xlsx files with the header row in the active language. Each button names its
// template and format in `data-` attributes, so one handler serves them all.
export const ImportTemplates = () => {
  const t = useTranslations('ImportTemplates');

  const handleDownload = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const { template, format } = event.currentTarget.dataset;
      if (!isTemplateKind(template)) return;
      const texts = templateTextsOf(t);
      const name = TEMPLATE_FILE_NAMES[template];
      if (format === 'csv') {
        saveFile(
          new Blob([templateCsv(template, texts)], {
            type: 'text/csv;charset=utf-8',
          }),
          `${name}.csv`,
        );
        return;
      }
      saveFile(
        new Blob([templateWorkbook(template, texts)], { type: XLSX_MIME_TYPE }),
        `${name}.xlsx`,
      );
    },
    [t],
  );

  return (
    <section className="flex w-full max-w-2xl flex-col gap-md">
      <header className="flex flex-col gap-xs">
        <Heading level={2}>{t('title')}</Heading>
        <Text size="sm" variant="muted">
          {t('description')}
        </Text>
      </header>

      <Card className="flex flex-col gap-lg">
        {TEMPLATE_KINDS.map(kind => (
          <div
            key={kind}
            className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-xs">
              <Heading level={3} size="sm">
                {t(`kinds.${kind}.title`)}
              </Heading>
              <Text size="sm" variant="muted">
                {t(`kinds.${kind}.description`)}
              </Text>
            </div>
            <div className="flex shrink-0 gap-sm">
              <Button
                fill="outline"
                size="sm"
                data-template={kind}
                data-format="csv"
                onClick={handleDownload}
              >
                {t('csv')}
              </Button>
              <Button
                fill="outline"
                size="sm"
                data-template={kind}
                data-format="excel"
                onClick={handleDownload}
              >
                {t('excel')}
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
};
