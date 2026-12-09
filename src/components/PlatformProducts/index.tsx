'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import { PlatformProductConfirm } from '@/components/PlatformProductConfirm';
import type { PlatformListingRow } from '@/types';
import { PlatformProductRow } from './PlatformProductRow';

type ItemOption = { id: string; code: string; name: string };

type PlatformProductsProps = {
  /** The platform products of the status shown. */
  rows: PlatformListingRow[];
  status: 'pending' | 'linked';
  /** The Business's inventory items, offered when a link is confirmed or changed. */
  items: readonly ItemOption[];
  /** True for the Admin, who confirms and links; a User only reads the list. */
  canEdit: boolean;
};

// The Platform products list (T-65, Q7): pending products wait for confirmation, linked
// products show the items they use. A save reloads the page from the server.
export const PlatformProducts = ({
  rows,
  status,
  items,
  canEdit,
}: PlatformProductsProps) => {
  const t = useTranslations('PlatformProducts');
  const router = useRouter();
  const [selected, setSelected] = useState<PlatformListingRow | null>(null);

  const handleOpen = useCallback(
    (row: PlatformListingRow) => setSelected(row),
    [],
  );
  const handleClose = useCallback((isOpen: boolean) => {
    if (!isOpen) setSelected(null);
  }, []);
  const handleSaved = useCallback(() => {
    setSelected(null);
    router.refresh();
  }, [router]);
  const handleShowPending = useCallback(
    () => router.push('?view=platform&status=pending'),
    [router],
  );
  const handleShowLinked = useCallback(
    () => router.push('?view=platform&status=linked'),
    [router],
  );

  return (
    <Card className="flex flex-col gap-md">
      <Heading level={2}>{t('title')}</Heading>
      <Text size="sm">{t('description')}</Text>
      <div className="flex gap-sm">
        <Button
          variant={status === 'pending' ? 'primary' : 'secondary'}
          size="sm"
          onClick={handleShowPending}
        >
          {t('tabPending')}
        </Button>
        <Button
          variant={status === 'linked' ? 'primary' : 'secondary'}
          size="sm"
          onClick={handleShowLinked}
        >
          {t('tabLinked')}
        </Button>
      </div>
      {rows.length === 0 ? (
        <Text size="sm">{t('empty')}</Text>
      ) : (
        <ul>
          {rows.map(row => (
            <PlatformProductRow
              key={row.id}
              row={row}
              canEdit={canEdit}
              onOpen={handleOpen}
            />
          ))}
        </ul>
      )}
      <PlatformProductConfirm
        isOpen={selected !== null}
        row={selected}
        items={items}
        onOpenChange={handleClose}
        onSaved={handleSaved}
      />
    </Card>
  );
};
