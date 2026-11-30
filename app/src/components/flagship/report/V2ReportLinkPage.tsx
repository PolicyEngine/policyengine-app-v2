import type { ReactNode } from 'react';
import { isAccountId } from '@/api/v2Associations';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import V2EconomyReportPage from '@/components/flagship/report/V2EconomyReportPage';
import { Stack } from '@/components/ui';
import { spacing } from '@/designTokens';
import { isApiReportId } from '@/hooks/useFlagshipReport';
import { useSharedReport } from '@/hooks/useFlagshipStores';

interface V2ReportLinkPageProps {
  link: string;
  /**
   * The v1 report page, for a report not on v2: a numbered link, or a
   * saved report that names only its v1 report. It opens a numbered link
   * with accounts too.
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
 * - `/{c}/report/{number}`, a v1 report output's number: the v1 report, as
 *   it shows today. API v2 keeps no record of which of its reports an API v1 report
 *   became, so a numbered link always opens its v1 report.
 * - A UUID that is a saved report's (`/v2/shared-reports`): the v2 report
 *   it names, with its owner's title and changes; one that names only a v1
 *   report shows through the v1 report until it is migrated.
 * - Any other UUID: the v2 report with that ID.
 * - Anything else is an old link the v1 page says no longer opens.
 */
export default function V2ReportLinkPage({ link, renderV1Report }: V2ReportLinkPageProps) {
  const uuidLink = isAccountId(link);
  const sharedQuery = useSharedReport(uuidLink ? link : undefined);

  if (isApiReportId(link)) {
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
