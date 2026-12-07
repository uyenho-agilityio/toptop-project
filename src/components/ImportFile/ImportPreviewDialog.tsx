import { useTranslations } from 'next-intl';
import { Button, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import type { ImportPreview } from '@/types';

// The preview of a file import (spec m2-import-entry, T-37): what the import would save,
// row by row for the first rows. Nothing is written until the user confirms.

type ImportPreviewDialogProps = {
  isOpen: boolean;
  preview: ImportPreview | null;
  isSaving: boolean;
  onConfirm: () => void;
  onOpenChange: (isOpen: boolean) => void;
};

export const ImportPreviewDialog = ({
  isOpen,
  preview,
  isSaving,
  onConfirm,
  onOpenChange,
}: ImportPreviewDialogProps) => {
  const t = useTranslations('Import');
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t('closePreview')}
        className="max-h-dvh overflow-y-auto"
      >
        <div className="flex flex-col gap-xl">
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">{t('previewTitle')}</DialogTitle>
            <DialogDescription>
              {preview &&
                t('previewSummary', {
                  total: preview.counts.total,
                  new: preview.counts.new,
                  updated: preview.counts.updated,
                  unchanged: preview.counts.unchanged,
                  notInFile: preview.counts.notInFile,
                })}
            </DialogDescription>
          </div>

          {preview && (
            <div className="max-h-80 overflow-y-auto">
              <ul className="flex flex-col gap-xs text-sm">
                {preview.rows.map(line => (
                  <li key={line.row}>
                    {t('previewRow', {
                      row: line.row,
                      orderId: line.platformOrderId,
                      sku: line.sku,
                      change: t(`changes.${line.change}`),
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview && preview.counts.total > preview.rows.length && (
            <Text size="sm" variant="muted">
              {t('previewMore', {
                shown: preview.rows.length,
                total: preview.counts.total,
              })}
            </Text>
          )}

          <div className="flex justify-end gap-sm">
            <Button
              variant="secondary"
              fill="ghost"
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
            >
              {t('cancelButton')}
            </Button>
            <Button
              isLoading={isSaving}
              loadingLabel={t('saving')}
              onClick={onConfirm}
            >
              {t('confirmButton')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
