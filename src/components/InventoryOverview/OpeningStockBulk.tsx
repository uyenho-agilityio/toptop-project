'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Button, Text } from '@/components/commons';
import { InventoryBulkEntry } from '@/components/InventoryBulkEntry';
import type { OpeningStockItem } from '@/types';

type OpeningStockBulkProps = {
  count: number;
  items: readonly OpeningStockItem[];
  canEdit: boolean;
};

// The notice of items whose opening stock was never entered, with the Admin's bulk entry
// button (T-74, Q-STK-7). A User sees the count only.
export const OpeningStockBulk = ({
  count,
  items,
  canEdit,
}: OpeningStockBulkProps) => {
  const t = useTranslations('InventoryOverview');
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const handleOpenChange = useCallback((next: boolean) => setIsOpen(next), []);
  const handleOpen = useCallback(() => setIsOpen(true), []);
  const handleSaved = useCallback(() => router.refresh(), [router]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-border p-lg">
      <Text>{t('notCounted', { count })}</Text>
      {canEdit && (
        <Button variant="secondary" onClick={handleOpen}>
          {t('bulkEntry')}
        </Button>
      )}
      {canEdit && (
        <InventoryBulkEntry
          isOpen={isOpen}
          items={items}
          onOpenChange={handleOpenChange}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
};
