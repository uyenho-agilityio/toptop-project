'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import {
  Alert,
  Button,
  Card,
  Heading,
  LoadingIndicator,
  Select,
  Text,
} from '@/components/commons';
import {
  IMPORT_FILE_ERRORS,
  IMPORT_PROBLEM_ROWS,
  SHOP_PLATFORM_LABELS,
  type ImportFileErrorCode,
} from '@/constants';
import { HttpError, importOrders, previewOrders } from '@/services';
import type {
  ImportPlanCounts,
  ImportPreview,
  ImportProblem,
  ShopView,
} from '@/types';
import {
  checkImportFile,
  decodeImportText,
  findMisplacedHeader,
  pickSheet,
  problemsCsv,
  readFileType,
  type MisplacedHeader,
} from '@/utils';
import { ImportPreviewDialog } from './ImportPreviewDialog';
import { problemsWorkbook } from './problems-workbook';
import { openWorkbook, type Workbook } from './workbook';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type ImportFileProps = {
  /** The Business's shops; only the active ones take a file. */
  shops: ShopView[];
};

// The file last chosen: the file, its name and what the file-level checks found. A CSV
// file keeps its decoded text (null when it is not UTF-8) and the header line it was
// found on, when that is not the expected one.
type PickedFile = {
  file: File;
  name: string;
  errors: ImportFileErrorCode[];
  text: string | null;
  misplaced: MisplacedHeader | null;
};

// What the last attempt left on screen: the counts it saved, the row problems the
// server listed, or a refusal with nothing saved.
type ImportOutcome =
  | {
      kind: 'saved';
      counts: ImportPlanCounts;
      unclassifiedOrders: number;
    }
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
  const sheetSelectId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeShops = shops.filter(shop => shop.status === 'active');
  const [shopId, setShopId] = useState('');
  const [picked, setPicked] = useState<PickedFile | null>(null);
  // The workbook of a picked `.xlsx` file, and the sheet the import reads from it.
  const [workbook, setWorkbook] = useState<Workbook | null>(null);
  const [sheet, setSheet] = useState('');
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
  const sheetOptions = [
    { value: '', label: t('chooseSheet') },
    ...(workbook?.sheetNames ?? []).map(name => ({ value: name, label: name })),
  ];
  const hasShop = shopId !== '';
  // An `.xlsx` file is ready only once its sheet is known; a CSV file needs no sheet.
  const isReady =
    picked !== null &&
    picked.errors.length === 0 &&
    (workbook === null || sheet !== '');

  const openFilePicker = () => fileInputRef.current?.click();

  const resetResult = () => {
    setPreview(null);
    setOutcome(null);
  };

  const handleShopChange = (value: string) => {
    setShopId(value);
    setPicked(null);
    setWorkbook(null);
    setSheet('');
    resetResult();
  };

  const handleSheetChange = (value: string) => {
    setSheet(value);
    resetResult();
  };

  // Checks the file at once. An `.xlsx` file is opened here, and its sheet picked when
  // the workbook has only one; several sheets wait for the Admin to choose.
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    resetResult();
    setWorkbook(null);
    setSheet('');
    if (!file) {
      setPicked(null);
      return;
    }
    const errors = checkImportFile({ name: file.name, size: file.size });
    let book: Workbook | null = null;
    if (errors.length === 0 && readFileType(file.name) === 'xlsx') {
      try {
        book = openWorkbook(await file.arrayBuffer());
      } catch {
        errors.push(IMPORT_FILE_ERRORS.unreadable);
      }
    }
    // A CSV file is read as bytes and must be UTF-8; its header must be on its row.
    let text: string | null = null;
    let misplaced: MisplacedHeader | null = null;
    if (errors.length === 0 && readFileType(file.name) === 'csv') {
      text = decodeImportText(new Uint8Array(await file.arrayBuffer()));
      if (text === null) errors.push(IMPORT_FILE_ERRORS.notUtf8);
      else {
        misplaced = findMisplacedHeader(text);
        if (misplaced) errors.push(IMPORT_FILE_ERRORS.headerNotOnRow);
      }
    }
    // The Admin may have picked another file while this one was read.
    if (fileInputRef.current?.files?.[0] !== file) return;
    if (book) {
      const chosen = pickSheet(book.sheetNames);
      if ('name' in chosen) setSheet(chosen.name);
      else if (chosen.error === IMPORT_FILE_ERRORS.noSheet)
        errors.push(chosen.error);
    }
    setWorkbook(book);
    setPicked({ file, name: file.name, errors, text, misplaced });
  };

  // The file as the API takes it: the text of the CSV file, or the chosen sheet of the
  // workbook as CSV text, read in the browser.
  const bodyOf = async (current: PickedFile) => {
    const base = {
      shopId,
      fileName: current.name,
      fileSize: current.file.size,
    };
    if (workbook) return { ...base, sheet, text: workbook.csvOf(sheet) };
    // A CSV file that reached this point was checked as UTF-8 when it was chosen.
    return { ...base, sheet: null, text: current.text ?? '' };
  };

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

  // The preview stays open, with its loading state, until the server answers.
  const handleConfirm = async (confirmShop: boolean) => {
    if (!picked) return;
    setIsBusy(true);
    setOutcome(null);
    try {
      const saved = await importOrders({
        ...(await bodyOf(picked)),
        confirmShop,
      });
      setOutcome({
        kind: 'saved',
        counts: saved.counts,
        unclassifiedOrders: saved.unclassifiedOrders,
      });
    } catch (error) {
      setOutcome(outcomeOf(error));
    } finally {
      setPreview(null);
      setIsBusy(false);
    }
  };

  // The reason of a row problem, translated; a repeated line names its first row.
  const reasonOf = (problem: ImportProblem) =>
    t(`rowErrors.${problem.reason}`, { related: problem.related ?? '' });

  // The row problems of the last attempt, as the download lists them: row, column and
  // reason (Q-IMP-3). Every problem is in the file, not only the ones on the page.
  const problemLines = () =>
    outcome?.kind === 'problems'
      ? outcome.problems.map(problem => ({
          row: problem.row,
          column: problem.column,
          message: reasonOf(problem),
        }))
      : [];

  const saveFile = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleDownloadProblems = () => {
    const csv = problemsCsv(problemLines());
    saveFile(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      'import-problems.csv',
    );
  };

  const handleDownloadProblemsExcel = () => {
    saveFile(
      new Blob([problemsWorkbook(problemLines())], { type: XLSX_MIME_TYPE }),
      'import-problems.xlsx',
    );
  };

  // Closing the dialog (Cancel, the close button or Escape) saves nothing.
  // While the import runs, the dialog cannot be closed.
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen && !isBusy) setPreview(null);
  };

  return (
    <div className="flex w-full flex-col gap-xl">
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
            accept=".csv,.xlsx"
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

        {workbook && workbook.sheetNames.length > 1 && (
          <div className="flex flex-col gap-xs">
            <label htmlFor={sheetSelectId} className="text-sm font-medium">
              {t('sheetLabel')}
            </label>
            <Select
              id={sheetSelectId}
              value={sheet}
              onChange={handleSheetChange}
              options={sheetOptions}
              className="w-full max-w-sm"
            />
          </div>
        )}

        {picked && picked.errors.length > 0 && (
          <Alert variant="error" role="alert">
            <ul className="flex flex-col gap-xs">
              <li className="font-medium">
                {t('refused', { name: picked.name })}
              </li>
              {picked.errors.map(code => (
                <li key={code}>
                  {code === IMPORT_FILE_ERRORS.headerNotOnRow &&
                  picked.misplaced
                    ? t('errors.headerNotOnRow', picked.misplaced)
                    : t(`errors.${code}`)}
                </li>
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

        {isBusy && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/70">
            <LoadingIndicator label={t('saving')} size="xl" />
          </div>
        )}

        <ImportPreviewDialog
          isOpen={preview !== null}
          preview={preview}
          isSaving={isBusy}
          shopLabel={
            shopOptions.find(option => option.value === shopId)?.label ?? ''
          }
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
            {outcome.unclassifiedOrders > 0 &&
              ` ${t('unclassifiedOrders', { count: outcome.unclassifiedOrders })}`}
          </Alert>
        )}
        {outcome?.kind === 'problems' && (
          <Alert variant="error" role="alert">
            <ul className="flex flex-col gap-xs">
              {outcome.problems.slice(0, IMPORT_PROBLEM_ROWS).map(problem => (
                <li key={`${problem.row}:${problem.column}:${problem.reason}`}>
                  {t('problemLine', {
                    row: problem.row,
                    column: problem.column,
                    reason: reasonOf(problem),
                  })}
                </li>
              ))}
            </ul>
            {outcome.problems.length > IMPORT_PROBLEM_ROWS && (
              <Text size="sm">
                {t('problemsMore', {
                  shown: IMPORT_PROBLEM_ROWS,
                  total: outcome.problems.length,
                })}
              </Text>
            )}
            <div className="mt-sm flex flex-wrap gap-sm">
              <Button
                type="button"
                variant="secondary"
                onClick={handleDownloadProblems}
              >
                {t('downloadProblems')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleDownloadProblemsExcel}
              >
                {t('downloadProblemsExcel')}
              </Button>
            </div>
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
