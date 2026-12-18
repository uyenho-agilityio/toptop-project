'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import {
  Button,
  Card,
  Heading,
  Table,
  TableBody,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { SupplierDialog } from '@/components/SupplierDialog';
import { updateSupplier } from '@/services';
import type { SupplierListPage, SupplierView } from '@/types';
import { cn } from '@/utils';
import { SupplierCard } from './SupplierCard';
import { SupplierRow } from './SupplierRow';

type SupplierListProps = {
  /** The suppliers of the Business, loaded on the server. */
  page: SupplierListPage;
  /** True for the Admin, who adds, edits and deactivates; a User only views. */
  canEdit: boolean;
  className?: string;
};

type DialogState = { isOpen: boolean; supplier: SupplierView | null };

// The Suppliers tab (T-76): one row per supplier with its contact details, lead time and
// credit days. A table from md up; one card per supplier below it. Saves reload the page
// from the server, so the list never shows a value the server did not confirm.
export const SupplierList = ({
  page,
  canEdit,
  className,
}: SupplierListProps) => {
  const t = useTranslations('Suppliers');
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>({
    isOpen: false,
    supplier: null,
  });
  const [isToggleFailed, setIsToggleFailed] = useState(false);

  const handleAddClick = useCallback(
    () => setDialog({ isOpen: true, supplier: null }),
    [],
  );
  const handleEditSupplier = useCallback(
    (supplier: SupplierView) => setDialog({ isOpen: true, supplier }),
    [],
  );
  const handleDialogOpenChange = useCallback(
    (isOpen: boolean) => setDialog(current => ({ ...current, isOpen })),
    [],
  );
  const handleSaved = useCallback(() => {
    setDialog({ isOpen: false, supplier: null });
    router.refresh();
  }, [router]);
  const handleToggleSupplier = useCallback(
    async (supplier: SupplierView) => {
      setIsToggleFailed(false);
      try {
        await updateSupplier(supplier.id, {
          status: supplier.status === 'inactive' ? 'active' : 'inactive',
        });
        router.refresh();
      } catch {
        setIsToggleFailed(true);
      }
    },
    [router],
  );
  const handleToggle = useCallback(
    (supplier: SupplierView) => {
      void handleToggleSupplier(supplier);
    },
    [handleToggleSupplier],
  );

  return (
    <div className={cn('flex flex-col gap-xl', className)}>
      <header className="flex flex-wrap items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <Heading level={1}>{t('title')}</Heading>
          <Text size="sm" variant="muted">
            {t('description')}
          </Text>
        </div>
        {canEdit && <Button onClick={handleAddClick}>{t('add')}</Button>}
      </header>

      {isToggleFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('toggleFailed')}
        </Text>
      )}

      {page.suppliers.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text variant="muted">{t('empty')}</Text>
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table className="w-full text-sm">
              <TableHead className="bg-background text-muted-foreground text-left text-xs">
                <TableRow className="border-border border-b">
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.name')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.contactPerson')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.phone')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.email')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.leadTime')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.creditDays')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium"
                  >
                    {t('columns.status')}
                  </TableHeaderCell>
                  {canEdit && (
                    <TableHeaderCell
                      scope="col"
                      className="px-lg py-md font-medium"
                    >
                      {t('columns.actions')}
                    </TableHeaderCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {page.suppliers.map(supplier => (
                  <SupplierRow
                    key={supplier.id}
                    supplier={supplier}
                    canEdit={canEdit}
                    onEdit={handleEditSupplier}
                    onToggle={handleToggle}
                  />
                ))}
              </TableBody>
            </Table>
          </Card>

          <ul className="flex flex-col gap-md md:hidden">
            {page.suppliers.map(supplier => (
              <li key={supplier.id}>
                <SupplierCard
                  supplier={supplier}
                  canEdit={canEdit}
                  onEdit={handleEditSupplier}
                  onToggle={handleToggle}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {canEdit && (
        <SupplierDialog
          isOpen={dialog.isOpen}
          supplier={dialog.supplier}
          onOpenChange={handleDialogOpenChange}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
};
