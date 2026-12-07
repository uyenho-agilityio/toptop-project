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
              <table className="w-full text-left text-sm">
                <thead className="bg-background text-muted-foreground text-xs">
                  <tr className="border-border border-b">
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.row')}
                    </th>
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.order')}
                    </th>
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.sku')}
                    </th>
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.change')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map(line => (
                    <tr key={line.row} className="border-border border-b">
                      <td className="px-md py-sm tabular-nums">{line.row}</td>
                      <td className="px-md py-sm break-all">
                        {line.platformOrderId}
                      </td>
                      <td className="px-md py-sm break-all">{line.sku}</td>
                      <td className="px-md py-sm">
                        {t(`changes.${line.change}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
