'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import { Dialog, DialogContent } from '@/components/ui';
import { TEMPLATE_FILE_NAMES, type TemplateKind } from '@/constants';
import {
  createItems,
  exportListings,
  previewCreateItems,
  type CreateItemsPreview,
} from '@/services';
import { saveFile, templateTextsOf, templateWorkbook } from '@/utils';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The two backup files: the items, and the platform products with their links (Q-TPL-3).
const BACKUP_FILES: {
  kind: TemplateKind;
  source: 'items' | 'platform';
}[] = [
  { kind: 'inventory_items', source: 'items' },
  { kind: 'platform_listings', source: 'platform' },
];

type PlatformCreateItemsProps = {
  /** Called after the run, so the list can reload from the server. */
  onSaved: () => void;
};

// The create action (Q-MAP-4): the shop owner creates items for the pending platform
// products once, after a backup. The dialog shows the counts first and asks for the run.
export const PlatformCreateItems = ({ onSaved }: PlatformCreateItemsProps) => {
  const t = useTranslations('PlatformCreateItems');
  const tTemplates = useTranslations('ImportTemplates');
  const [isOpen, setIsOpen] = useState(false);
  const [preview, setPreview] = useState<CreateItemsPreview | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // The dialog opens only when the counts are in, so it never shows an empty state first.
  const handleOpen = useCallback(async () => {
    setIsFailed(false);
    setIsLoading(true);
    try {
      setPreview(await previewCreateItems());
      setIsOpen(true);
    } catch {
      setIsFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setIsOpen(nextOpen);
  }, []);

  const handleCreate = useCallback(async () => {
    setIsRunning(true);
    setIsFailed(false);
    try {
      await createItems();
      setIsOpen(false);
      onSaved();
    } catch {
      setIsFailed(true);
    } finally {
      setIsRunning(false);
    }
  }, [onSaved]);

  const handleExport = useCallback(async () => {
    setIsExporting(true);
    setIsFailed(false);
    try {
      const texts = templateTextsOf(tTemplates);
      for (const { kind, source } of BACKUP_FILES) {
        const { rows } = await exportListings(source);
        saveFile(
          new Blob([templateWorkbook(kind, texts, rows)], {
            type: XLSX_MIME_TYPE,
          }),
          `${TEMPLATE_FILE_NAMES[kind]}.xlsx`,
        );
      }
    } catch {
      setIsFailed(true);
    } finally {
      setIsExporting(false);
    }
  }, [tTemplates]);

  const canCreate = preview !== null && preview.toDraft + preview.toLink > 0;

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="ml-auto"
        onClick={handleOpen}
        disabled={isLoading}
      >
        {t('open')}
      </Button>
      {isFailed && !isOpen && <Text size="sm">{t('previewFailed')}</Text>}
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="flex flex-col gap-md" closeLabel={t('close')}>
          <Heading level={3}>{t('title')}</Heading>
          <Text size="sm">{t('backupNotice')}</Text>
          {preview !== null && (
            <ul className="flex flex-col gap-xs">
              <li>
                <Text size="sm">{t('waiting', { n: preview.pending })}</Text>
              </li>
              <li>
                <Text size="sm">{t('toDraft', { n: preview.toDraft })}</Text>
              </li>
              <li>
                <Text size="sm">{t('toLink', { n: preview.toLink })}</Text>
              </li>
              <li>
                <Text size="sm">
                  {t('waitForBase', { n: preview.waitForBase })}
                </Text>
              </li>
              <li>
                <Text size="sm">
                  {t('comboKept', { n: preview.comboKept })}
                </Text>
              </li>
            </ul>
          )}
          {isFailed && <Text size="sm">{t('failed')}</Text>}
          <div className="flex justify-end gap-sm">
            <Button
              size="sm"
              variant="secondary"
              onClick={handleExport}
              disabled={isExporting}
            >
              {t('exportBackup')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              onClick={handleCreate}
              disabled={!canCreate || isRunning}
            >
              {t('confirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
