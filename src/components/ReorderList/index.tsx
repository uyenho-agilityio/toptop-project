'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Heading, Text } from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import {
  PurchaseRecordForm,
  type PurchasePrefill,
} from '@/components/PurchaseRecords/PurchaseRecordForm';
import { Dialog, DialogContent } from '@/components/ui';
import type {
  PurchaseItemOption,
  ReorderListPage,
  ReorderListRow,
  SupplierView,
} from '@/types';
import { ReorderRow } from './ReorderRow';

type ReorderListProps = {
  /** The items to reorder and the unchecked count, loaded on the server. */
  page: ReorderListPage;
  /** The active suppliers the purchase form can choose. */
  suppliers: SupplierView[];
  /** The active items the purchase form can choose. Empty when the User cannot add purchases. */
  items: PurchaseItemOption[];
  /** True for the Admin, who starts a purchase from a row. */
  canEdit: boolean;
};

// The Products-to-reorder list (T-71, spec m3-inventory "Items to reorder"). Each row shows
// the stock, the reorder point, the quantity on order and the reminder. The Admin's button
// opens the purchase form with the item, the suggested quantity and the main supplier.
export const ReorderList = ({
  page,
  suppliers,
  items,
  canEdit,
}: ReorderListProps) => {
  const t = useTranslations('ReorderList');
  const router = useRouter();
  const [prefill, setPrefill] = useState<PurchasePrefill | null>(null);

  // The main supplier of each listed item, so the form can fill it in when it is chosen.
  const mainSuppliers = Object.fromEntries(
    page.rows.flatMap(row =>
      row.supplierId ? [[row.skuId, row.supplierId] as const] : [],
    ),
  );

  const handleCreate = useCallback(
    (row: ReorderListRow) =>
      setPrefill({
        skuId: row.skuId,
        quantity: row.suggestedQuantity ?? 1,
        supplierId: row.supplierId,
      }),
    [],
  );

  const handleDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setPrefill(null);
  }, []);

  const handleSaved = useCallback(() => {
    setPrefill(null);
    router.refresh();
  }, [router]);

  return (
    <section>
      <Heading level={2}>{t('title')}</Heading>
      {page.uncheckedCount > 0 && (
        <Text variant="muted">
          {t('unchecked', { count: page.uncheckedCount })}
        </Text>
      )}
      {page.rows.length === 0 ? (
        <Text>{t('empty')}</Text>
      ) : (
        <ul>
          {page.rows.map(row => (
            <ReorderRow
              key={row.skuId}
              row={row}
              canEdit={canEdit}
              canSeeSuppliers={page.canSeeSuppliers}
              onCreate={handleCreate}
            />
          ))}
        </ul>
      )}
      {page.rows.length > 0 && <InventoryPagination paging={page.paging} />}

      <Dialog open={prefill !== null} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          closeLabel={t('dialogClose')}
          className="max-h-dvh overflow-y-auto md:max-w-3xl"
        >
          {prefill && (
            <PurchaseRecordForm
              record={null}
              suppliers={suppliers}
              items={items}
              mainSuppliers={mainSuppliers}
              prefill={prefill}
              onCancel={() => handleDialogOpenChange(false)}
              onSaved={handleSaved}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};
