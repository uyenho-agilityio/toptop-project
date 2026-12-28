import { useTranslations } from 'next-intl';
import { RFM_SEGMENTS, type RfmPlatformSummary } from '@/utils';

type SegmentTableProps = {
  summary: RfmPlatformSummary;
  caption: string;
};

const formatShare = (share: number) => `${(share * 100).toFixed(1)}%`;

// The RFM segments of one platform: buyers, share of net revenue and the rule-based suggestion.
export const SegmentTable = ({ summary, caption }: SegmentTableProps) => {
  const t = useTranslations('CustomerRfm');
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="px-md py-sm font-medium">{t('segmentTitle')}</th>
          <th className="px-md py-sm font-medium">{t('buyers')}</th>
          <th className="px-md py-sm font-medium">{t('revenueShare')}</th>
          <th className="px-md py-sm font-medium">{t('suggestedAction')}</th>
        </tr>
      </thead>
      <tbody>
        {RFM_SEGMENTS.map(segment => (
          <tr key={segment}>
            <td className="px-md py-sm">{t(`segment.${segment}`)}</td>
            <td className="px-md py-sm">{summary.segments[segment].buyers}</td>
            <td className="px-md py-sm">
              {formatShare(summary.segments[segment].revenueShare)}
            </td>
            <td className="px-md py-sm">{t(`advice.${segment}`)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
