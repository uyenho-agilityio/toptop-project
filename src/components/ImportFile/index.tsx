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
import { HttpError, importOrders } from '@/services';
import type { ImportPlanCounts, ImportProblem, ShopView } from '@/types';
import { checkImportFile } from '@/utils';

type ImportFileProps = {
  /** The Business's shops; only the active ones take a file. */
  shops: ShopView[];
};

// The file last chosen: the file, its name and what the file-level checks found.
type PickedFile = { file: File; name: string; errors: ImportFileErrorCode[] };

// What the last import attempt left on screen: the counts it saved, the row problems
// the server listed, or a refusal with nothing saved.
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
// upload one platform report file (checked at once), then import it. The server checks
// every row again; nothing is saved when it refuses.
export const ImportFile = ({ shops }: ImportFileProps) => {
  const t = useTranslations('Import');
  const shopSelectId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeShops = shops.filter(shop => shop.status === 'active');
  const [shopId, setShopId] = useState('');
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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

  const handleShopChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setShopId(event.target.value);
    setPicked(null);
    setOutcome(null);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setOutcome(null);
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

  const handleImport = async () => {
    if (!picked) return;
    setIsSaving(true);
    setOutcome(null);
    try {
      const saved = await importOrders({
        shopId,
        fileName: picked.name,
        fileSize: picked.file.size,
        text: await picked.file.text(),
      });
      setOutcome({ kind: 'saved', counts: saved.counts });
    } catch (error) {
      setOutcome(outcomeOf(error));
    } finally {
      setIsSaving(false);
    }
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
            <Button type="button" onClick={handleImport} disabled={isSaving}>
              {t('importButton')}
            </Button>
          </div>
        )}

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
                    reason: t(`rowErrors.${problem.reason}`, {
                      related: problem.related ?? '',
                    }),
                  })}
                </li>
              ))}
            </ul>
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
