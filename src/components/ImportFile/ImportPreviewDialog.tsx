import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Text } from '@/components/commons';
import { useFormat } from '@/hooks';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';
import type { ImportChangedValue, ImportPreview } from '@/types';
import { changedValuesOf } from '@/utils';

// The preview of a file import (spec m2-import-entry, T-37): what the import would save,
// row by row for the first rows. Nothing is written until the user confirms.

type ImportPreviewDialogProps = {
  isOpen: boolean;
  preview: ImportPreview | null;
  isSaving: boolean;
  /** The shop the file goes to, as the picker names it; the first-import text names it. */
  shopLabel: string;
  /** Called with the Admin's shop confirmation; false when the shop has imported before. */
  onConfirm: (confirmShop: boolean) => void;
  onOpenChange: (isOpen: boolean) => void;
};

export const ImportPreviewDialog = ({
  isOpen,
  preview,
  isSaving,
  shopLabel,
  onConfirm,
  onOpenChange,
}: ImportPreviewDialogProps) => {
  const t = useTranslations('Import');
  const tManual = useTranslations('ManualEntry');
  const { formatDateTime, formatMoney, formatNumber } = useFormat();
  // The preview the Admin ticked the shop box for: a new preview starts unconfirmed.
  const [confirmedPreview, setConfirmedPreview] =
    useState<ImportPreview | null>(null);
  const isShopConfirmed = preview !== null && confirmedPreview === preview;
  const needsShopConfirm = preview?.firstImport === true;

  // A value as the preview shows it; a missing value is a dash.
  const valueText = (
    field: ImportChangedValue['field'],
    value: string | number | null,
  ) => {
    if (value === null) return '-';
    switch (field) {
      case 'status':
        return tManual(`statuses.${value}`);
      case 'orderTime':
        return formatDateTime(String(value));
      case 'quantity':
        return formatNumber(Number(value));
      case 'unitPrice':
      case 'discount':
        return formatMoney(Number(value));
      default:
        return String(value);
    }
  };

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

          {preview?.settlementRows && (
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
                      {t('previewColumns.date')}
                    </th>
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.amount')}
                    </th>
                    <th scope="col" className="px-md py-sm font-medium">
                      {t('previewColumns.change')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {preview.settlementRows.map(line => (
                    <tr key={line.row} className="border-border border-b">
                      <td className="px-md py-sm tabular-nums">{line.row}</td>
                      <td className="px-md py-sm break-all">
                        {line.platformOrderId}
                      </td>
                      <td className="px-md py-sm">{line.date ?? '-'}</td>
                      <td className="px-md py-sm tabular-nums">
                        {formatMoney(line.amount)}
                      </td>
                      <td className="px-md py-sm">
                        {t(`changes.${line.change}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview && !preview.settlementRows && (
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
                        <ul className="text-muted-foreground flex flex-col gap-xs">
                          {changedValuesOf(line.before, line.after).map(
                            change => (
                              <li key={change.field}>
                                {t('valueLine', {
                                  field: t(`valueNames.${change.field}`),
                                  from: valueText(change.field, change.from),
                                  to: valueText(change.field, change.to),
                                })}
                              </li>
                            ),
                          )}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview &&
            (preview.settlementRows ?? preview.rows).length > 0 &&
            preview.counts.total >
              (preview.settlementRows ?? preview.rows).length && (
              <Text size="sm" variant="muted">
                {t('previewMore', {
                  shown: (preview.settlementRows ?? preview.rows).length,
                  total: preview.counts.total,
                })}
              </Text>
            )}

          {needsShopConfirm && (
            <label className="flex items-start gap-sm text-sm">
              <input
                type="checkbox"
                checked={isShopConfirmed}
                onChange={event =>
                  setConfirmedPreview(event.target.checked ? preview : null)
                }
                className="mt-xs size-4 accent-primary"
              />
              <span>{t('firstImportConfirm', { shop: shopLabel })}</span>
            </label>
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
              disabled={needsShopConfirm && !isShopConfirmed}
              onClick={() => onConfirm(isShopConfirmed)}
            >
              {t('confirmButton')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
