'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import {
  Alert,
  Button,
  Card,
  Heading,
  Select,
  Text,
} from '@/components/commons';
import { SHOP_PLATFORM_LABELS, type ImportFileErrorCode } from '@/constants';
import { HttpError, importOrders, previewOrders } from '@/services';
import type {
  ImportPlanCounts,
  ImportPreview,
  ImportProblem,
  ShopView,
} from '@/types';
import { checkImportFile, problemsCsv } from '@/utils';
import { ImportPreviewDialog } from './ImportPreviewDialog';

type ImportFileProps = {
  /** The Business's shops; only the active ones take a file. */
  shops: ShopView[];
};

// The file last chosen: the file, its name and what the file-level checks found.
type PickedFile = { file: File; name: string; errors: ImportFileErrorCode[] };

// What the last attempt left on screen: the counts it saved, the row problems the
// server listed, or a refusal with nothing saved.
type ImportOutcome =
  | { kind: 'saved'; counts: ImportPlanCounts }
  | { kind: 'problems'; problems: ImportProblem[] }
  | { kind: 'failed' };

type ProblemBody = { problems?: ImportProblem[] };

// Reads the row problems of a 422 refusal; any other failure is a plain refusal.
const outcomeOf = (error: unknown): ImportOutcome => {
  if (error instanceof HttpError && error.status === 422) {
    const { problems } = (error.body ?? {}) as ProblemBody;
    if (problems && problems.length > 0) return { kind: 'problems', problems };
  }
  return { kind: 'failed' };
};

// The first steps of a file import (spec m2-import-entry.md, T-37): choose the shop,
// upload one platform report file (checked at once), preview what the import would
// save, then import it once the user confirms. The server checks every row again;
// nothing is saved when it refuses or when the user does not confirm.
export const ImportFile = ({ shops }: ImportFileProps) => {
  const t = useTranslations('Import');
  const shopSelectId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeShops = shops.filter(shop => shop.status === 'active');
  const [shopId, setShopId] = useState('');
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const shopOptions = [
    { value: '', label: t('chooseShop') },
    ...activeShops.map(shop => ({
      value: shop.id,
      label: `${shop.name} (${SHOP_PLATFORM_LABELS[shop.platform]})`,
    })),
  ];
  const hasShop = shopId !== '';
  const isReady = picked !== null && picked.errors.length === 0;

  const openFilePicker = () => fileInputRef.current?.click();

  const resetResult = () => {
    setPreview(null);
    setOutcome(null);
  };

  const handleShopChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setShopId(event.target.value);
    setPicked(null);
    resetResult();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    resetResult();
    if (!file) {
      setPicked(null);
      return;
    }
    setPicked({
      file,
      name: file.name,
      errors: checkImportFile({ name: file.name, size: file.size }),
    });
  };

  // The file as the API takes it: its text, read in the browser.
  const bodyOf = async (current: PickedFile) => ({
    shopId,
    fileName: current.name,
    fileSize: current.file.size,
    text: await current.file.text(),
  });

  const handlePreview = async () => {
    if (!picked) return;
    setIsBusy(true);
    setOutcome(null);
    try {
      setPreview(await previewOrders(await bodyOf(picked)));
    } catch (error) {
      setOutcome(outcomeOf(error));
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!picked) return;
    setIsBusy(true);
    setPreview(null);
    setOutcome(null);
    try {
      const saved = await importOrders(await bodyOf(picked));
      setOutcome({ kind: 'saved', counts: saved.counts });
    } catch (error) {
      setOutcome(outcomeOf(error));
    } finally {
      setIsBusy(false);
    }
  };

  // The reason of a row problem, translated; a repeated line names its first row.
  const reasonOf = (problem: ImportProblem) =>
    t(`rowErrors.${problem.reason}`, { related: problem.related ?? '' });

  // The row problems as a CSV file: row, column and reason, formula-safe (Q-IMP-3).
  const handleDownloadProblems = () => {
    if (outcome?.kind !== 'problems') return;
    const csv = problemsCsv(
      outcome.problems.map(problem => ({
        row: problem.row,
        column: problem.column,
        message: reasonOf(problem),
      })),
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'import-problems.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  // Closing the dialog (Cancel, the close button or Escape) saves nothing.
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) setPreview(null);
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <Heading level={1} size="lg">
          {t('title')}
        </Heading>
        <Text variant="muted">{t('description')}</Text>
      </div>

      <Card className="flex flex-col gap-lg">
        {activeShops.length === 0 ? (
          <Alert variant="warning" role="status">
            {t('noShops')}
          </Alert>
        ) : (
          <div className="flex flex-col gap-xs">
            <label htmlFor={shopSelectId} className="text-sm font-medium">
              {t('shopLabel')}
            </label>
            <Select
              id={shopSelectId}
              value={shopId}
              onChange={handleShopChange}
              options={shopOptions}
              className="w-full max-w-sm"
            />
          </div>
        )}

        <div className="flex flex-col items-center gap-sm rounded-xl border border-dashed border-border p-lg text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            aria-label={t('fileLabel')}
            disabled={!hasShop}
            onChange={handleFileChange}
            className="sr-only"
            tabIndex={-1}
          />
          <Text as="span" className="font-medium">
            {t('dropTitle')}
          </Text>
          <Text as="span" size="sm" variant="muted">
            {t('dropHint')}
          </Text>
          <Button type="button" onClick={openFilePicker} disabled={!hasShop}>
            {t('chooseFile')}
          </Button>
          {!hasShop && activeShops.length > 0 && (
            <Text as="span" size="sm" variant="muted">
              {t('pickShopFirst')}
            </Text>
          )}
        </div>

        {picked && picked.errors.length > 0 && (
          <Alert variant="error" role="alert">
            <ul className="flex flex-col gap-xs">
              <li className="font-medium">
                {t('refused', { name: picked.name })}
              </li>
              {picked.errors.map(code => (
                <li key={code}>{t(`errors.${code}`)}</li>
              ))}
            </ul>
          </Alert>
        )}
        {isReady && (
          <div className="flex flex-col items-start gap-sm">
            <Alert variant="success" role="status">
              {t('accepted', { name: picked.name })}
            </Alert>
            <Button type="button" onClick={handlePreview} disabled={isBusy}>
              {t('previewButton')}
            </Button>
          </div>
        )}

        <ImportPreviewDialog
          isOpen={preview !== null}
          preview={preview}
          isSaving={isBusy}
          onConfirm={handleConfirm}
          onOpenChange={handleOpenChange}
        />

        {outcome?.kind === 'saved' && (
          <Alert variant="success" role="status">
            {t('imported', {
              total: outcome.counts.total,
              new: outcome.counts.new,
              updated: outcome.counts.updated,
              unchanged: outcome.counts.unchanged,
              notInFile: outcome.counts.notInFile,
            })}
          </Alert>
        )}
        {outcome?.kind === 'problems' && (
          <Alert variant="error" role="alert">
            <ul className="flex flex-col gap-xs">
              {outcome.problems.map(problem => (
                <li key={`${problem.row}:${problem.column}:${problem.reason}`}>
                  {t('problemLine', {
                    row: problem.row,
                    column: problem.column,
                    reason: reasonOf(problem),
                  })}
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="secondary"
              onClick={handleDownloadProblems}
            >
              {t('downloadProblems')}
            </Button>
          </Alert>
        )}
        {outcome?.kind === 'failed' && (
          <Alert variant="error" role="alert">
            {t('importFailed')}
          </Alert>
        )}
      </Card>
    </div>
  );
};
