'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Button, Heading, LoadingIndicator, Text } from '@/components/commons';
import { Dialog, DialogContent } from '@/components/ui';
import { TEMPLATE_FILE_NAMES } from '@/constants';
import {
  createItems,
  exportListings,
  previewCreateItems,
  type CreateItemsPreview,
} from '@/services';
import { saveFile, templateTextsOf, templateWorkbook } from '@/utils';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The backup is the items already standardised in the Inventory tab. The platform file can
// always be exported again from TikTok, so the platform products are not backed up.
const BACKUP_FILE = { kind: 'inventory_items', source: 'items' } as const;

type PlatformCreateItemsProps = {
  /** Called after the run, so the list can reload from the server. */
  onSaved: () => void;
  /** True when no platform product is pending, so there is nothing to create from (Q-MAP-4). */
  isDisabled?: boolean;
};

// The create action (Q-MAP-4): the shop owner creates items for the pending platform
// products once, after a backup. The dialog shows the counts first and asks for the run.
export const PlatformCreateItems = ({
  onSaved,
  isDisabled = false,
}: PlatformCreateItemsProps) => {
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

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      // The dialog cannot close while the items are being created.
      if (!nextOpen && isRunning) return;
      setIsOpen(nextOpen);
    },
    [isRunning],
  );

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
      const { rows } = await exportListings(BACKUP_FILE.source);
      saveFile(
        new Blob([templateWorkbook(BACKUP_FILE.kind, texts, rows)], {
          type: XLSX_MIME_TYPE,
        }),
        `${TEMPLATE_FILE_NAMES[BACKUP_FILE.kind]}.xlsx`,
      );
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
        disabled={isLoading || isDisabled}
      >
        {t('open')}
      </Button>
      {isFailed && !isOpen && <Text size="sm">{t('previewFailed')}</Text>}
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent
          className="flex flex-col gap-md"
          closeLabel={t('close')}
          isCloseDisabled={isRunning}
        >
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
            </ul>
          )}
          {isFailed && <Text size="sm">{t('failed')}</Text>}
          <div className="flex justify-end gap-sm">
            <Button
              size="sm"
              variant="secondary"
              onClick={handleExport}
              disabled={isExporting || isRunning}
            >
              {t('exportBackup')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleOpenChange(false)}
              disabled={isRunning}
            >
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              onClick={handleCreate}
              disabled={!canCreate || isRunning}
            >
              {isRunning ? (
                <LoadingIndicator label={t('creating')} size="sm" />
              ) : (
                t('confirm')
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
