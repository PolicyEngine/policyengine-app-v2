import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAccountId } from '@/api/v2Associations';
import { fetchV2ReportByLegacyNumber } from '@/api/v2Reports';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import V2EconomyReportPage from '@/components/flagship/report/V2EconomyReportPage';
import { Stack } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { isApiReportId } from '@/hooks/useFlagshipReport';
import { useSharedReport } from '@/hooks/useFlagshipStores';

interface V2ReportLinkPageProps {
  link: string;
  /**
   * The v1 report page, for a report not yet on v2: a numbered link no v2
   * report was migrated from, or a saved report that names only its v1
   * report. It opens a numbered link with accounts too.
   */
  renderV1Report: (props: { userReportId: string; openNumberedLink: boolean }) => ReactNode;
}

function Loading() {
  return (
    <Stack style={{ padding: spacing['2xl'], alignItems: 'center' }}>
      <RunLoading label="Loading report" />
    </Stack>
  );
}

/**
 * A report link on the v2 routes, opened by what it names:
 *
 * - `/{c}/report/{number}`, a v1 report output's number: the v2 report
 *   migrated from it (`GET /v2/reports/by-legacy-number/{n}`), whose own
 *   link replaces it. Until the one-time migration has run, no v2 report
 *   is, and the v1 report shows as it does today.
 * - A UUID that is a saved report's (`/v2/shared-reports`): the v2 report
 *   it names, with its owner's title and changes; one that names only a v1
 *   report shows through the v1 report until it is migrated.
 * - Any other UUID: the v2 report with that ID.
 * - Anything else is an old link the v1 page says no longer opens.
 */
export default function V2ReportLinkPage({ link, renderV1Report }: V2ReportLinkPageProps) {
  const countryId = useCurrentCountry();
  const nav = useAppNavigate();
  const numbered = isApiReportId(link);
  const migrated = useQuery({
    queryKey: ['v2-report-by-legacy-number', countryId, link],
    queryFn: () => fetchV2ReportByLegacyNumber(countryId, Number(link)),
    enabled: numbered,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const uuidLink = isAccountId(link);
  const sharedQuery = useSharedReport(uuidLink ? link : undefined);
  const migratedReportId = migrated.data?.id;

  useEffect(() => {
    if (migratedReportId) {
      nav.replace(`/${countryId}/report/${migratedReportId}`);
    }
  }, [migratedReportId, countryId, nav]);

  if (numbered) {
    if (migrated.isLoading || migratedReportId) {
      return <Loading />;
    }
    if (migrated.isError) {
      return <ReportLoadError notFound={false} onRetry={() => migrated.refetch()} />;
    }
    return renderV1Report({ userReportId: link, openNumberedLink: true });
  }
  if (!uuidLink) {
    return renderV1Report({ userReportId: link, openNumberedLink: false });
  }
  if (sharedQuery.isLoading) {
    return <Loading />;
  }
  if (sharedQuery.isError) {
    return <ReportLoadError notFound={false} onRetry={() => sharedQuery.refetch()} />;
  }
  const shared = sharedQuery.data ?? null;
  if (shared && !shared.record.reportId) {
    return renderV1Report({ userReportId: link, openNumberedLink: false });
  }
  return (
    <V2EconomyReportPage link={link} reportId={shared?.record.reportId ?? link} shared={shared} />
  );
}
