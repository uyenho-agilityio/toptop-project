'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DEFAULT_WARN_DAYS } from '@/constants';
import { getExpirySetting, listLots } from '@/services';
import type { StockLotView } from '@/types';
import { appDate, expiryStatus, type ExpiryStatus } from '@/utils';

type ExpiryLotsProps = {
  skuId: string;
  /** Today as `yyyy-mm-dd` in the app calendar; the current day by default. */
  today?: string;
};

// The lots of one item with their expiry status (T-68, spec m3-inventory Q-TRK-3). Users see
// quantities and dates, never money. The status is worked out from the Business's warning window.
export const ExpiryLots = ({ skuId, today = appDate() }: ExpiryLotsProps) => {
  const t = useTranslations('ExpiryLots');
  const [lots, setLots] = useState<StockLotView[] | null>(null);
  const [warnDays, setWarnDays] = useState(DEFAULT_WARN_DAYS);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([listLots(skuId), getExpirySetting()])
      .then(([list, setting]) => {
        if (!isCurrent) return;
        setLots(list);
        setWarnDays(setting.warnDays);
      })
      .catch(() => {
        if (isCurrent) setLots([]);
      });
    return () => {
      isCurrent = false;
    };
  }, [skuId]);

  const statusLabel = (status: ExpiryStatus) => {
    switch (status) {
      case 'expired':
        return t('status.expired');
      case 'expiring':
        return t('status.expiring');
      case 'ok':
        return t('status.ok');
    }
  };

  if (lots === null) return null;
  if (lots.length === 0) return <p>{t('empty')}</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className="px-sm py-xs whitespace-nowrap">
              {t('lotCode')}
            </th>
            <th scope="col" className="px-sm py-xs whitespace-nowrap">
              {t('expiresOn')}
            </th>
            <th scope="col" className="px-sm py-xs whitespace-nowrap">
              {t('quantity')}
            </th>
            <th scope="col" className="px-sm py-xs whitespace-nowrap">
              {t('status.label')}
            </th>
          </tr>
        </thead>
        <tbody>
          {lots.map(lot => (
            <tr key={lot.id}>
              <td className="px-sm py-xs whitespace-nowrap">{lot.lotCode}</td>
              <td className="px-sm py-xs whitespace-nowrap tabular-nums">
                {lot.expiresOn}
              </td>
              <td className="px-sm py-xs whitespace-nowrap tabular-nums">
                {lot.quantity}
              </td>
              <td className="px-sm py-xs whitespace-nowrap">
                {statusLabel(expiryStatus(lot.expiresOn, today, warnDays))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
