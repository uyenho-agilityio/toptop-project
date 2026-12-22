'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import { Dialog, DialogContent } from '@/components/ui';
import { createItems, previewCreateItems } from '@/services';
import type { CreateItemsPreview } from '@/services';

type PlatformCreateItemsProps = {
  /** Called after the run, so the list can reload from the server. */
  onSaved: () => void;
};

// The create action (Q-MAP-4): the shop owner creates items for the pending platform
// products once, after a backup. The dialog shows the counts first and asks for the run.
export const PlatformCreateItems = ({ onSaved }: PlatformCreateItemsProps) => {
  const t = useTranslations('PlatformCreateItems');
  const [isOpen, setIsOpen] = useState(false);
  const [preview, setPreview] = useState<CreateItemsPreview | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;
    previewCreateItems()
      .then(result => {
        if (!isCancelled) setPreview(result);
      })
      .catch(() => {
        if (!isCancelled) setIsFailed(true);
      });
    return () => {
      isCancelled = true;
    };
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setPreview(null);
    setIsFailed(false);
    setIsOpen(true);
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

  return (
    <>
      <Button size="sm" variant="secondary" onClick={handleOpen}>
        {t('open')}
      </Button>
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
            </ul>
          )}
          {isFailed && <Text size="sm">{t('failed')}</Text>}
          <div className="flex justify-end gap-sm">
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
              disabled={preview === null || isRunning}
            >
              {t('confirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
