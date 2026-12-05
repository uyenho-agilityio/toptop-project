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
import type { ShopView } from '@/types';
import { checkImportFile } from '@/utils';

type ImportFileProps = {
  /** The Business's shops; only the active ones take a file. */
  shops: ShopView[];
};

// The file last chosen: its name and what the file-level checks found.
type PickedFile = { name: string; errors: ImportFileErrorCode[] };

// The first step of a file import (spec m2-import-entry.md, T-37): choose the shop,
// then upload one platform report file. The file-level checks run at once; the row
// checks and the preview come with the next steps.
export const ImportFile = ({ shops }: ImportFileProps) => {
  const t = useTranslations('Import');
  const shopSelectId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeShops = shops.filter(shop => shop.status === 'active');
  const [shopId, setShopId] = useState('');
  const [picked, setPicked] = useState<PickedFile | null>(null);

  const shopOptions = [
    { value: '', label: t('chooseShop') },
    ...activeShops.map(shop => ({
      value: shop.id,
      label: `${shop.name} (${SHOP_PLATFORM_LABELS[shop.platform]})`,
    })),
  ];
  const hasShop = shopId !== '';

  const openFilePicker = () => fileInputRef.current?.click();

  const handleShopChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setShopId(event.target.value);
    setPicked(null);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setPicked(null);
      return;
    }
    setPicked({
      name: file.name,
      errors: checkImportFile({ name: file.name, size: file.size }),
    });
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
        {picked && picked.errors.length === 0 && (
          <Alert variant="success" role="status">
            {t('accepted', { name: picked.name })}
          </Alert>
        )}
      </Card>
    </div>
  );
};
