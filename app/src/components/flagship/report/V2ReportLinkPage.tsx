import type { ReactNode } from 'react';
import { isAccountId } from '@/api/v2Associations';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import V2EconomyReportPage from '@/components/flagship/report/V2EconomyReportPage';
import { Stack } from '@/components/ui';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore, useSharedReport } from '@/hooks/useFlagshipStores';
import { useNewestV2ReportRun, useV2Report } from '@/hooks/useV2Reports';
import SavedHouseholdReportPage from '@/pages/flagship/SavedHouseholdReport.page';

interface V2ReportLinkPageProps {
  link: string;
  /** The run the link's `?run=` names; none when it names none. */
  runId: string | null;
  /**
   * The v1 report page, for a link that isn't a UUID, or a saved report
   * that names only its v1 report. It opens a numbered link only where
   * accounts don't exist; elsewhere it says the link no longer opens.
   */
  renderV1Report: (props: { userReportId: string }) => ReactNode;
}

function Loading() {
  return (
    <Stack style={{ padding: spacing['2xl'], alignItems: 'center' }}>
      <RunLoading label="Loading report" />
    </Stack>
  );
}

function NotFound() {
  // Nothing to try again: the link names no report this session can open.
  return <ReportLoadError notFound onRetry={() => undefined} />;
}

/**
 * A report link on the v2 routes, opened by what it names:
 *
 * - Anything that isn't a UUID goes to the v1 report page. A numbered link
 *   (`/{c}/report/{number}`, a v1 report output's number) opens its v1
 *   report there only where accounts don't exist, as a report saved only
 *   in this browser links it; where accounts exist, it is an old link the
 *   v1 page says no longer opens. Any other link that isn't a UUID (an old
 *   browser-only "sur-" link) never opens.
 * - A UUID, where accounts exist (the session has an account store), is a
 *   saved report's ID (`/v2/shared-reports`), never a report's: the v2
 *   report it names, with its owner's title and changes, at the run
 *   `?run=` names, else the saved report's current run; one that names
 *   only a v1 report shows through the v1 report until it is migrated. A
 *   UUID that is no saved report's is not found.
 * - A UUID where accounts don't exist (sign-in off, or outside the US and
 *   UK) is a v2 report's own ID, as a report saved only in this browser
 *   links it, at the run `?run=` names; without one, at the report's
 *   newest run, whatever its status, where the v2 routes serve the
 *   country (elsewhere it is not found).
 *
 * A v2 report that is a household report opens on the household report
 * page (SavedHouseholdReportPage), with the same link and `?run=`. Its kind
 * comes from the read of the report's runs (`GET /v2/reports/{id}/runs`)
 * where there is no run to read the report at: a link without accounts
 * that names no run, and a saved report with no current run opened by a
 * link that names none, which opens on neither page until that read
 * answers, as the economy report page starts such a report's first run for
 * any reader and the household report page only for its owner. Otherwise
 * it comes from the economy report page's own read of the report at the
 * run it shows, which this page shares, so an economy report link sends
 * nothing more; until that read answers, the economy report page shows.
 */
export default function V2ReportLinkPage({ link, runId, renderV1Report }: V2ReportLinkPageProps) {
  // The same condition that decides where a run saves its report.
  const { isAccount } = useFlagshipReportStore();
  const uuidLink = isAccountId(link);
  const sharedQuery = useSharedReport(uuidLink && isAccount ? link : undefined);
  const countryId = useCurrentCountry();
  const sharedRecord = sharedQuery.data?.record;
  // A saved report with no current run, opened by a link that names no
  // run, has no run to read its report at: its runs give the report's
  // kind instead, as they do for a link without accounts.
  const unrunReportId =
    uuidLink && isAccount && !runId && !sharedRecord?.reportRunId
      ? (sharedRecord?.reportId ?? undefined)
      : undefined;
  const newestRun = useNewestV2ReportRun(
    countryId,
    uuidLink && !isAccount && !runId ? link : unrunReportId
  );
  // The report and run the economy report page would read, read here too
  // (the same query, sent once) for the report's kind.
  const readReportId = !uuidLink
    ? undefined
    : isAccount
      ? (sharedRecord?.reportId ?? undefined)
      : link;
  const readRunId = runId ?? (isAccount ? (sharedRecord?.reportRunId ?? null) : null);
  const reportRead = useV2Report(countryId, readRunId ? readReportId : undefined, {
    runId: readRunId,
  });
  const isHousehold = reportRead.kind === 'household';

  if (!uuidLink) {
    return renderV1Report({ userReportId: link });
  }
  if (!isAccount) {
    if (runId) {
      return isHousehold ? (
        <SavedHouseholdReportPage countryId={countryId} link={link} runId={runId} />
      ) : (
        <V2EconomyReportPage link={link} reportId={link} runId={runId} shared={null} />
      );
    }
    if (newestRun.isLoading) {
      return <Loading />;
    }
    if (newestRun.notFound) {
      return <NotFound />;
    }
    if (newestRun.error) {
      return <ReportLoadError notFound={false} onRetry={() => newestRun.refetch()} />;
    }
    if (newestRun.kind === 'household') {
      return <SavedHouseholdReportPage countryId={countryId} link={link} runId={newestRun.runId} />;
    }
    return (
      <V2EconomyReportPage link={link} reportId={link} runId={newestRun.runId} shared={null} />
    );
  }
  if (sharedQuery.isLoading) {
    return <Loading />;
  }
  if (sharedQuery.isError) {
    return <ReportLoadError notFound={false} onRetry={() => sharedQuery.refetch()} />;
  }
  const shared = sharedQuery.data ?? null;
  if (!shared) {
    return <NotFound />;
  }
  if (!shared.record.reportId) {
    return renderV1Report({ userReportId: link });
  }
  if (unrunReportId) {
    // The economy report page starts the first run of a report with no
    // current run for any reader, so it opens only once the report is
    // known not to be a household report.
    if (newestRun.isLoading) {
      return <Loading />;
    }
    if (newestRun.notFound) {
      return <NotFound />;
    }
    if (newestRun.error) {
      return <ReportLoadError notFound={false} onRetry={() => newestRun.refetch()} />;
    }
  }
  if (isHousehold || (unrunReportId && newestRun.kind === 'household')) {
    return <SavedHouseholdReportPage countryId={countryId} link={link} runId={runId} />;
  }
  return (
    <V2EconomyReportPage
      link={link}
      reportId={shared.record.reportId}
      runId={runId ?? shared.record.reportRunId ?? null}
      shared={shared}
    />
  );
}
