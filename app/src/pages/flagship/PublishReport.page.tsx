import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { IconArrowLeft } from '@tabler/icons-react';
import {
  readsV2Report,
  reportLinkPath,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { isPublicApiCountryId, type PublicApiCountryId } from '@/api/publicApi/client';
import { isAccountId } from '@/api/v2Associations';
import { usePublication } from '@/api/v2Publications';
import type { V2ReportItem } from '@/api/v2Reports';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import MinimumUserType from '@/components/auth/MinimumUserType';
import { SIDE_MARGIN } from '@/components/flagship/FlagshipShell';
import PublicationEditor, {
  type ReportRead,
} from '@/components/flagship/publishedReport/PublicationEditor';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import { EmptyState, ErrorState } from '@/components/flagship/states';
import { Button, Stack, Title } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReportRecordQuery, useSharedReport } from '@/hooks/useFlagshipStores';
import { useMe } from '@/hooks/useMe';
import { useLinkedHouseholds, useReportHouseholdCards } from '@/hooks/useReportHouseholdCards';
import { useUserType } from '@/hooks/useUserType';
import { useV2Report, useV2ReportAtRun } from '@/hooks/useV2Reports';
import { householdsOnPage } from '@/libs/flagship/publicationContent';

interface PublishReportPageProps {
  /** The address's ID: the saved report's user-report association. */
  userReportId: string;
  /** Everyone who can be named as an author of the page. */
  authors: ArticleAuthor[];
  /** The addresses under /research/ that the website uses for other pages. */
  takenSlugs: readonly string[];
}

/**
 * The page where a report's author publishes it, at
 * `/{country}/report/{user-report association ID}/publish`. It is for the
 * report's owner, when they are an author or an admin; anyone else goes to the
 * report's own page.
 */
export default function PublishReportPage({
  userReportId,
  authors,
  takenSlugs,
}: PublishReportPageProps) {
  const countryId = useCurrentCountry();
  const userType = useUserType();
  const toReport = <ToReport countryId={countryId} userReportId={userReportId} />;
  if (!isPublicApiCountryId(countryId) || !isAccountId(userReportId)) {
    return toReport;
  }
  if (userType === null) {
    return <UserTypeNotKnown countryId={countryId} userReportId={userReportId} />;
  }
  return (
    <MinimumUserType minimum="author" fallback={toReport}>
      <OwnReportPublisher
        countryId={countryId}
        userReportId={userReportId}
        authors={authors}
        takenSlugs={takenSlugs}
      />
    </MinimumUserType>
  );
}

/**
 * While the signed-in user's type isn't known: loading while `GET /v2/me`
 * runs, or, when it failed without an answer, why, with "Try again".
 * `MinimumUserType` decides once the type is known.
 */
function UserTypeNotKnown({
  countryId,
  userReportId,
}: {
  countryId: PublicApiCountryId;
  userReportId: string;
}) {
  const me = useMe();
  return (
    <WithoutForm countryId={countryId} userReportId={userReportId}>
      {me.isError ? (
        <ErrorState
          title="Could not load your PolicyEngine account"
          description={me.error.message}
          onRetry={() => me.refetch()}
        />
      ) : (
        <RunLoading label="Loading your account" />
      )}
    </WithoutForm>
  );
}

/** Sends the reader to the report's own page. */
function ToReport({ countryId, userReportId }: { countryId: string; userReportId: string }) {
  const { replace } = useAppNavigate();
  useEffect(() => {
    replace(reportLinkPath(countryId, userReportId));
  }, [replace, countryId, userReportId]);
  return null;
}

/**
 * A report of any kind at one of its runs. `useV2Report` gives an economy
 * report or a budget window, and the kind of any report; a household report
 * comes from the same query, read once.
 */
function useReportOfAnyKind(
  countryId: string,
  reportId: string | null | undefined,
  runId: string | null | undefined
): ReportRead {
  const read = useV2Report(countryId, reportId && runId ? reportId : undefined, { runId });
  const isHousehold = read.kind === 'household';
  const household = useV2ReportAtRun(countryId, isHousehold ? reportId : null, runId).data;
  return {
    report: read.report ?? household,
    // A household report reads as not found there, so its kind comes first.
    failed: !isHousehold && (!!read.error || read.notFound),
    refetch: read.refetch,
  };
}

/** Why the saved report can't be published at its current run; null when it can be. */
function currentRunRefusal(record: FlagshipReportRecord, current: ReportRead): string | null {
  if (!readsV2Report(record)) {
    return "This report was saved in an older format, which can't be published yet.";
  }
  if (!record.reportRunId) {
    return 'This report has not been calculated yet. Open it to calculate it, then publish it.';
  }
  switch (current.report?.run?.status) {
    case 'succeeded':
      return null;
    case 'failed':
      return "The report's calculation failed. Run it again, then publish it.";
    case 'pending':
    case 'running':
      return 'The report is still calculating. You can publish it once it has results.';
    default:
      return current.failed
        ? "The report's results could not be loaded."
        : "Loading the report's results…";
  }
}

function OwnReportPublisher({
  countryId,
  userReportId,
  authors,
  takenSlugs,
}: PublishReportPageProps & { countryId: PublicApiCountryId }) {
  const reasonId = useId();
  const recordQuery = useReportRecordQuery(userReportId);
  const record = recordQuery.data;
  const publishable = !!record && readsV2Report(record) ? record : null;
  const sharedQuery = useSharedReport(publishable ? userReportId : undefined);
  const publicationQuery = usePublication(countryId, userReportId, { enabled: !!publishable });
  const publication = publicationQuery.data;

  const currentRunId = publishable?.reportRunId ?? null;
  const shownRunId = publication?.versions[0]?.run_id ?? currentRunId;
  const reportId = publication === undefined ? null : publishable?.reportId;
  const current = useReportOfAnyKind(countryId, reportId, currentRunId);
  const shown = useReportOfAnyKind(countryId, reportId, shownRunId);

  // Kept once read, so the form, with what its author wrote, stays open while
  // the report is read at another run.
  const [openedReport, setOpenedReport] = useState<V2ReportItem>();
  if (!openedReport && shown.report) {
    setOpenedReport(shown.report);
  }

  const linkedHouseholds = useLinkedHouseholds({
    countryId,
    userReportId: publishable ? userReportId : null,
    report: openedReport,
    reportRunId: currentRunId,
  });
  const publishedHouseholds = useMemo(
    () => householdsOnPage(publication?.content ?? []),
    [publication]
  );
  const openingCards = useReportHouseholdCards({
    countryId,
    linked: linkedHouseholds.households,
    report: openedReport,
    shown: publishedHouseholds,
  });
  /** The runs that the report and its households have now, read together. */
  const readCurrentRuns = async () => {
    const [{ data: currentRecord }, households] = await Promise.all([
      recordQuery.refetch({ throwOnError: true }),
      linkedHouseholds.readAgain(),
    ]);
    return { reportRunId: currentRecord?.reportRunId ?? null, households };
  };
  // Once they are read, the form stays open too while one is read again.
  const [householdsRead, setHouseholdsRead] = useState(false);
  if (!householdsRead && linkedHouseholds.ready && openingCards.ready) {
    setHouseholdsRead(true);
  }

  if (record === null) {
    return <ToReport countryId={countryId} userReportId={userReportId} />;
  }
  const failedQuery = [recordQuery, sharedQuery, publicationQuery].find(
    (query) => query.isError && query.data === undefined
  );
  if (failedQuery) {
    return (
      <WithoutForm countryId={countryId} userReportId={userReportId}>
        <ErrorState title="Could not load the report" onRetry={() => failedQuery.refetch()} />
      </WithoutForm>
    );
  }
  if (!householdsRead && linkedHouseholds.failed) {
    return (
      <WithoutForm countryId={countryId} userReportId={userReportId}>
        <ErrorState title="Could not load the report" onRetry={() => linkedHouseholds.refetch()} />
      </WithoutForm>
    );
  }
  if (
    record &&
    publication !== undefined &&
    sharedQuery.data &&
    publishable &&
    openedReport &&
    householdsRead
  ) {
    return (
      <PublicationEditor
        countryId={countryId}
        record={publishable}
        shared={sharedQuery.data}
        publication={publication}
        openedReport={openedReport}
        linkedHouseholds={linkedHouseholds.households}
        readCurrentRuns={readCurrentRuns}
        shown={shown}
        currentRunRefusal={currentRunRefusal(publishable, current)}
        authors={authors}
        takenSlugs={takenSlugs}
      />
    );
  }
  if (record && (!publishable || (publication === null && !currentRunId))) {
    return (
      <WithoutForm countryId={countryId} userReportId={userReportId}>
        <EmptyState
          title={<span id={reasonId}>{currentRunRefusal(record, current)}</span>}
          action={
            <Button disabled aria-describedby={reasonId}>
              Publish
            </Button>
          }
        />
      </WithoutForm>
    );
  }
  if (shown.failed || sharedQuery.data === null) {
    return (
      <WithoutForm countryId={countryId} userReportId={userReportId}>
        <ErrorState
          title="Could not load the report"
          onRetry={() => Promise.all([shown.refetch(), sharedQuery.refetch()])}
        />
      </WithoutForm>
    );
  }
  return (
    <Stack style={{ padding: spacing['2xl'], alignItems: 'center' }}>
      <RunLoading label="Loading the report" />
    </Stack>
  );
}

/**
 * The page when there is no form to show, with the way back to the report,
 * within the side margin of the workspace's other pages: the shell leaves
 * this page out of it, because the form fills the content area to its edges.
 */
function WithoutForm({
  countryId,
  userReportId,
  children,
}: {
  countryId: string;
  userReportId: string;
  children: ReactNode;
}) {
  const nav = useAppNavigate();
  return (
    <Stack className={SIDE_MARGIN} style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
      <div>
        <Button
          variant="link"
          size="sm"
          style={{ paddingInline: 0 }}
          onClick={() => nav.push(reportLinkPath(countryId, userReportId))}
        >
          <IconArrowLeft aria-hidden />
          Back to the report
        </Button>
      </div>
      <Title order={1} style={{ margin: 0, fontSize: typography.fontSize['2xl'] }}>
        Publish this report
      </Title>
      {children}
    </Stack>
  );
}
