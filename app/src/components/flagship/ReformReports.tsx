import { useId } from 'react';
import { IconArrowRight, IconExternalLink, IconRefresh } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  readsV2Report,
  reportLink,
  reportPath,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import {
  runsCurrentLawAlone,
  simulationPolicyId,
  V2_CURRENT_LAW_POLICY_ID,
  v2ReportYear,
  type V2ReportSummary,
} from '@/api/v2Reports';
import ArchiveConfirmationDialog from '@/components/flagship/ArchiveConfirmationDialog';
import { Badge, Button, Stack, Text } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { ARCHIVE_FAILURE_MESSAGE, type ArchiveReport } from '@/hooks/useArchiveReport';
import { useV2ReportAtRun, useV2ReportSummary } from '@/hooks/useV2Reports';
import type { CountryId } from '@/libs/countries';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import { ranAgainstReform, UNNAMED_COMPARISON } from '@/libs/flagship/reportComparison';
import { flagshipReportQueryKeys, readReportMeta } from '@/libs/flagship/runReport';
import type { RootState } from '@/store';
import { formatLocalDate } from '@/utils/dateUtils';

/** The versions an API v1 report's stored result carries, as far as its row compares them. */
interface ResultVersions {
  /** The country package's version. */
  model_version?: unknown;
  /** The versions the result was computed with, the .py version among them. */
  policyengine_bundle?: { policyengine_version?: unknown } | null;
}

/**
 * The version an API v1 report's stored result was computed on, when it
 * says, of the kind the loaded metadata names (`metadata.version`): API
 * v1's metadata names the country package's version (`model_version`),
 * and API v2's catalog the .py version, which a result names only in its
 * version bundle (`policyengine_bundle.policyengine_version`). A result
 * that names none counts as out of date.
 */
function ranVersionOf(output: unknown, catalogOnApiV2: boolean): string | null {
  try {
    const result = (
      typeof output === 'string' ? JSON.parse(output) : output
    ) as ResultVersions | null;
    const version = catalogOnApiV2
      ? result?.policyengine_bundle?.policyengine_version
      : result?.model_version;
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/** The API's record of a v1 report: its year, how it ended, and when. None for a v2 report. */
function useApiReport(countryId: CountryId, apiReportId: string | null) {
  return useQuery({
    queryKey: flagshipReportQueryKeys.status(countryId, apiReportId ?? ''),
    queryFn: () => fetchReportById(countryId, apiReportId!),
    enabled: !!apiReportId,
    staleTime: 60_000,
    retry: false,
  }).data;
}

/**
 * Where a report stands, as the API's record says. A report whose page
 * closed before its results arrived still reads "pending" there until it
 * is opened again (the page saves the result), so only a known outcome
 * gets a badge.
 */
function ReportStatus({ status }: { status?: string }) {
  if (status === 'complete') {
    return <Badge variant="secondary">Done</Badge>;
  }
  if (status === 'error') {
    return <Badge variant="destructive">Failed</Badge>;
  }
  return null;
}

/** How a v2 report ended, as the v1 record's status words it: complete, error, or still going. */
function v2ReportOutcome(
  summary: Pick<V2ReportSummary, 'status'> | null | undefined
): string | undefined {
  if (!summary) {
    return undefined;
  }
  return summary.status === 'succeeded'
    ? 'complete'
    : summary.status === 'failed'
      ? 'error'
      : summary.status;
}

/**
 * Where a record's report stands: for a report on the v2 routes, its v2
 * report at the run the record shows; else the v1 report's record, as
 * before. A v2 record with no run (a row migrated from v1, not run since)
 * has not been calculated for it, whatever runs other readers started:
 * only the report's own fields (its year and baseline) are read, from its
 * summary, and none of its runs is shown.
 */
function useReportStanding(countryId: CountryId, report: FlagshipReportRecord) {
  const onV2 = readsV2Report(report);
  const catalogOnApiV2 = useSelector((state: RootState) => state.metadata.routes === 'v2');
  const v1Report = useApiReport(countryId, onV2 ? null : report.apiReportId);
  const v2RunId = onV2 ? (report.reportRunId ?? null) : null;
  const v2ReportAtRun = useV2ReportAtRun(countryId, onV2 ? report.reportId : null, v2RunId);
  const v2Summary = useV2ReportSummary(countryId, onV2 && !v2RunId ? report.reportId : null);
  if (onV2) {
    const v2Report = v2RunId ? v2ReportAtRun : v2Summary;
    const done = !!v2RunId && v2ReportAtRun?.status === 'succeeded';
    // Current law runs no policy; any other baseline is a reform's.
    const baselineRanReform = v2Report
      ? simulationPolicyId(v2Report.baseline_simulation) !== V2_CURRENT_LAW_POLICY_ID
      : undefined;
    return {
      known: !!v2Report,
      status: v2RunId ? v2ReportOutcome(v2ReportAtRun) : 'not_run',
      year:
        v2Report && v2ReportYear(v2Report) !== undefined
          ? String(v2ReportYear(v2Report))
          : undefined,
      ranModel: done ? (v2ReportAtRun?.run?.policyengine_version ?? null) : null,
      kind: v2Report?.kind,
      finishedAt: done ? (v2ReportAtRun?.run?.completed_at ?? null) : null,
      baselineSimulationId: undefined,
      baselineRanReform,
      // A household report can have one side alone, which is its baseline.
      ranOneReformAlone: !!baselineRanReform && !v2Report?.reform_simulation,
      ranCurrentLawAlone: v2Report ? runsCurrentLawAlone(v2Report) : undefined,
    };
  }
  const done = v1Report?.status === 'complete';
  return {
    known: !!v1Report,
    status: v1Report?.status,
    year: v1Report?.year,
    ranModel: done ? ranVersionOf(v1Report?.output, catalogOnApiV2) : null,
    kind: undefined,
    finishedAt: done && v1Report?.finished_at ? v1Report.finished_at : null,
    baselineSimulationId: v1Report?.simulation_1_id,
    baselineRanReform: undefined,
    ranOneReformAlone: false,
    // An API v1 report's record doesn't say.
    ranCurrentLawAlone: undefined,
  };
}

/**
 * A saved reform's latest report on its library card: done, failed, or
 * still running (any other state the API's record is in).
 */
export function LatestReportBadge({
  countryId,
  report,
}: {
  countryId: CountryId;
  report: FlagshipReportRecord;
}) {
  const standing = useReportStanding(countryId, report);
  // A v2 report with no run (one migrated from v1) has no result to report.
  // Opening it starts its first run, but the card shows no badge until the
  // owner's page saves a run as the saved report's current one, whatever
  // runs other readers have started.
  if (!standing.known || standing.status === 'not_run') {
    return null;
  }
  if (standing.status === 'complete' || standing.status === 'error') {
    return <ReportStatus status={standing.status} />;
  }
  return <Badge variant="outline">In progress</Badge>;
}

/**
 * The policy a report's baseline simulation ran, read only when asked
 * (`simulationId` set): whether the report was compared with a reform its
 * record no longer names.
 */
function useBaselinePolicyId(countryId: CountryId, simulationId: string | undefined) {
  return useQuery({
    queryKey: flagshipReportQueryKeys.simulation(countryId, simulationId ?? ''),
    queryFn: () => fetchSimulationById(countryId, simulationId!),
    enabled: !!simulationId,
    staleTime: Infinity,
    retry: false,
  }).data?.policy_id;
}

/**
 * What a report compared the reform with, when not current law: the same
 * reform against a saved reform is another report, and reads as one. The
 * run's details name it in the session that ran it; otherwise an account
 * record links the saved reform, named from this session's reforms. A
 * record that no longer links one (the reform was deleted, or the report
 * recomputed someone else's) shows its comparison by its baseline policy.
 * With `ranOneReformAlone`, the baseline is the one reform the report ran,
 * compared with nothing, so the row gives only its name.
 */
function ReportBaseline({
  countryId,
  report,
  baselineSimulationId,
  baselineRanReform,
  ranOneReformAlone,
  reformName,
}: {
  countryId: CountryId;
  report: FlagshipReportRecord;
  baselineSimulationId: string | undefined;
  /** A v2 report's: whether its baseline ran a policy (current law runs none). */
  baselineRanReform?: boolean;
  /** Whether it ran its baseline's policy alone, in the list of reports that name no saved reform. */
  ranOneReformAlone: boolean;
  reformName?: (reformId: string) => string | null | undefined;
}) {
  const namedLabel =
    readReportMeta(reportLink(report))?.baseline?.label ??
    (report.baselineReformId ? reformName?.(report.baselineReformId) || UNNAMED_COMPARISON : null);
  // Current law is the loaded metadata's, which is the page's country's,
  // read while it loads. A list of another country's reports (the admin
  // page shows them) can't be judged against it, so their baselines are
  // neither read nor named.
  const inMetadataCountry = useSelector(
    (state: RootState) => state.metadata.currentCountry === countryId
  );
  const currentLawPolicyId = useSelector((state: RootState) =>
    inMetadataCountry ? state.metadata.currentLawId : undefined
  );
  const baselinePolicyId = useBaselinePolicyId(
    countryId,
    namedLabel || !inMetadataCountry ? undefined : baselineSimulationId
  );
  const label =
    namedLabel ??
    (baselineRanReform || ranAgainstReform(baselinePolicyId, currentLawPolicyId)
      ? UNNAMED_COMPARISON
      : null);
  if (!label || (ranOneReformAlone && label === UNNAMED_COMPARISON)) {
    return null;
  }
  return (
    <span
      className="tw:truncate"
      style={{ minWidth: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
    >
      {ranOneReformAlone ? label : `Compared with ${label}`}
    </span>
  );
}

/**
 * How a report row opens its report: in this tab, at its page in a new
 * tab, or not at all.
 */
type ReportOpening =
  | { kind: 'thisTab'; open: () => void }
  | { kind: 'newTab'; href: string }
  | { kind: 'nowhere' };

/** A report row's way to its report, labelled for how far the report got. */
function OpenReport({ opening, done }: { opening: ReportOpening; done: boolean }) {
  const label = done ? 'View results' : 'Open';
  if (opening.kind === 'thisTab') {
    return (
      <Button size="sm" variant="outline" onClick={opening.open} style={{ width: '100%' }}>
        {label}
        <IconArrowRight size={14} />
      </Button>
    );
  }
  if (opening.kind === 'newTab') {
    return (
      <Button asChild size="sm" variant="outline" style={{ width: '100%' }}>
        <a href={opening.href} target="_blank" rel="noopener noreferrer">
          {label}
          <IconExternalLink size={14} aria-hidden />
          <span className="tw:sr-only"> (opens in a new tab)</span>
        </a>
      </Button>
    );
  }
  return null;
}

/** Fixed columns, so every report's date, status and actions align; one more for archiving. */
const ROW_COLUMNS =
  'tw:grid tw:grid-cols-[minmax(0,1fr)_72px_96px_132px] tw:max-sm:grid-cols-[minmax(0,1fr)_auto]';
const ROW_COLUMNS_WITH_ARCHIVING =
  'tw:grid tw:grid-cols-[minmax(0,1fr)_72px_96px_132px_120px] tw:max-sm:grid-cols-[minmax(0,1fr)_auto]';

/**
 * One report: what it scored, when its results are from, and the two ways
 * on — its stored results as of that run, or a fresh run of the same
 * report on today's model. "Archive" is offered only when the row is given
 * that action; an archived report, which only the admin's views list, is
 * marked "Archived". In the list of reports that name no saved reform, one
 * that ran a reform says that it isn't saved, and is headed by its own name,
 * the reform's or the bill's, since the rest of its row doesn't say which. So
 * is one whose row can't say what it ran.
 */
function ReportRow({
  countryId,
  report,
  first,
  opening,
  onRerun,
  rerunning,
  reformName,
  onArchive,
  archivePending = false,
  archiveColumn = !!onArchive,
  currentLawList = false,
}: {
  countryId: CountryId;
  report: FlagshipReportRecord;
  first: boolean;
  opening: ReportOpening;
  onRerun?: () => void;
  rerunning: boolean;
  reformName?: (reformId: string) => string | null | undefined;
  /** Archives the report: "Archive" on the row, which asks first. */
  onArchive?: () => void;
  /** The row's archive is being saved: its button waits. */
  archivePending?: boolean;
  /**
   * Whether the row keeps a column for archiving, so it aligns with rows
   * that have a button there: by default, when it has one itself.
   */
  archiveColumn?: boolean;
  /** The row is in the list of reports that name no saved reform (see ReformReports). */
  currentLawList?: boolean;
}) {
  const standing = useReportStanding(countryId, report);
  // A record saved through the API keeps no year (the report itself
  // carries it), so it is read from the API's record.
  const year = report.year ?? standing.year;
  const done = standing.status === 'complete';
  const currentModel = useSelector((state: RootState) => state.metadata.version);
  // The same reform on the same model gives the same results: a re-run
  // is offered only once the model has moved on from the one that ran it.
  // API v2's catalog names the .py version, which an API v2 report's run
  // and an API v1 report's version bundle both name too (ranVersionOf).
  const ranModel = standing.ranModel;
  const upToDate = !!ranModel && !!currentModel && ranModel === currentModel;
  // Re-run starts an economy report; a household report is re-run on its
  // own page (D2 · 5), so its row offers none.
  const rerun = standing.kind === 'household' ? undefined : onRerun;
  const finished = standing.finishedAt;
  // A household report of one saved reform alone still names it, as its baseline.
  const ranOneReformAlone = currentLawList && standing.ranOneReformAlone;
  const reformNotSaved =
    currentLawList &&
    standing.ranCurrentLawAlone === false &&
    !(ranOneReformAlone && report.baselineReformId);
  // A household report reads as one, beside a society-wide report's "2026 report".
  const yearAndKind = year
    ? `${reportYearLabel(year, countryId)} ${standing.kind === 'household' ? 'household report' : 'report'}`
    : standing.kind === 'household'
      ? 'Household report'
      : 'Report';
  const reportName =
    reformNotSaved || (currentLawList && standing.ranCurrentLawAlone === undefined)
      ? report.title
      : null;
  return (
    <div
      data-report-row=""
      className={archiveColumn ? ROW_COLUMNS_WITH_ARCHIVING : ROW_COLUMNS}
      style={{
        alignItems: 'center',
        columnGap: spacing.md,
        rowGap: spacing.xs,
        padding: `${spacing.sm} 0`,
        borderTop: first ? undefined : `1px solid ${colors.border.light}`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing.xs,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
            // A name without spaces wraps too, rather than running past its column.
            overflowWrap: reportName ? 'anywhere' : undefined,
          }}
        >
          {reportName || yearAndKind}
          {report.archived && <Badge variant="outline">Archived</Badge>}
        </span>
        {(reportName || reformNotSaved) && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {reportName && <span>{yearAndKind}</span>}
            {reportName && reformNotSaved && ' · '}
            {reformNotSaved && <span>Its reform isn&apos;t saved</span>}
          </span>
        )}
        <span
          className="tw:truncate"
          style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
        >
          {finished
            ? `Results from ${formatLocalDate(finished, 'short-month-day-year', countryId)}`
            : `Run ${formatLocalDate(report.createdAt, 'short-month-day-year', countryId)}`}
        </span>
        <ReportBaseline
          countryId={countryId}
          report={report}
          baselineSimulationId={standing.baselineSimulationId}
          baselineRanReform={standing.baselineRanReform}
          ranOneReformAlone={ranOneReformAlone}
          reformName={reformName}
        />
      </div>
      <span>
        <ReportStatus status={standing.status} />
      </span>
      <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {rerun && upToDate && (
          <span
            title={`Ran on model ${ranModel}, the current one`}
            style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            Up to date
          </span>
        )}
        {rerun && !upToDate && (
          <Button size="sm" variant="ghost" onClick={rerun} disabled={rerunning}>
            <IconRefresh size={14} />
            Re-run
          </Button>
        )}
      </span>
      <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <OpenReport opening={opening} done={done} />
      </span>
      {archiveColumn && (
        // On a narrow window, under the button that opens the report.
        <span
          className="tw:max-sm:col-start-2"
          style={{ display: 'flex', justifyContent: 'flex-end' }}
        >
          {onArchive && (
            <ArchiveConfirmationDialog
              ingredient="report"
              compact
              onConfirm={onArchive}
              disabled={archivePending}
            />
          )}
        </span>
      )}
    </div>
  );
}

/**
 * The reports run from one saved reform, newest first: the year each
 * scored, what it compared the reform with when not current law, when
 * it ran, how it ended when the API knows, and a way back to it — the
 * reform is where its reports are found again. Given `archive`, each row
 * that isn't archived can be archived; the admin's views give none, so
 * their rows only mark an archived report. With `currentLawList`, they are
 * instead the reports that name no saved reform (CurrentLawReportsView).
 */
export default function ReformReports({
  countryId,
  reports,
  onRerun,
  rerunning = false,
  reformName,
  openIn = 'thisTab',
  cannotOpenReason,
  emptyNote = 'No reports yet.',
  archive,
  currentLawList = false,
}: {
  countryId: CountryId;
  reports: FlagshipReportRecord[];
  /** Runs the report again: same reform, year, population and comparison. */
  onRerun?: (report: FlagshipReportRecord) => void;
  /** A run is starting; Re-run waits for it. */
  rerunning?: boolean;
  /** A saved reform's name, for the reform a report was compared with. */
  reformName?: (reformId: string) => string | null | undefined;
  /** Where a report opens: in this tab, or at its page in a new one. */
  openIn?: 'thisTab' | 'newTab';
  /** Why the reports can't be opened: shown once above them, and no report has a way to open it. */
  cannotOpenReason?: string;
  /** What the list says when no report was run from the reform. */
  emptyNote?: string;
  /** Archives a row's report; none shows no button. */
  archive?: ArchiveReport;
  /**
   * The reports name no saved reform: they ran current law alone, or a
   * reform that isn't saved, which their rows then say.
   */
  currentLawList?: boolean;
}) {
  const nav = useAppNavigate();
  const headingId = useId();
  const sorted = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Whether an archive of one of these reports could not be saved.
  const archiveFailed =
    !!archive?.failedRecordId && sorted.some((report) => report.id === archive.failedRecordId);
  // A report opens at its link: the account row's ID, which anyone can
  // open, or in this browser the v1 report's number, or the v2 report's
  // ID with the run it calculated (reportPath).
  const openingFor = (report: FlagshipReportRecord): ReportOpening => {
    if (cannotOpenReason) {
      return { kind: 'nowhere' };
    }
    const path = reportPath(countryId, report);
    return openIn === 'newTab'
      ? { kind: 'newTab', href: path }
      : { kind: 'thisTab', open: () => nav.push(path) };
  };

  return (
    <section
      aria-labelledby={headingId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
    >
      <Text
        id={headingId}
        style={{
          margin: 0,
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
        }}
      >
        {currentLawList ? 'Reports' : 'Reports that include this reform'}
      </Text>
      {sorted.length === 0 ? (
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          {emptyNote}
        </Text>
      ) : (
        <>
          {cannotOpenReason && (
            <Text
              style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
            >
              {cannotOpenReason}
            </Text>
          )}
          {archiveFailed && (
            <Text
              role="alert"
              style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
            >
              {ARCHIVE_FAILURE_MESSAGE}
            </Text>
          )}
          <Stack style={{ gap: 0 }}>
            {sorted.map((report, index) => (
              <ReportRow
                key={report.id}
                countryId={countryId}
                report={report}
                first={index === 0}
                opening={openingFor(report)}
                onRerun={onRerun && (() => onRerun(report))}
                rerunning={rerunning}
                reformName={reformName}
                onArchive={
                  archive && !report.archived ? () => archive.archiveReport(report) : undefined
                }
                archivePending={!!archive?.pendingRecordIds.includes(report.id)}
                archiveColumn={!!archive}
                currentLawList={currentLawList}
              />
            ))}
          </Stack>
        </>
      )}
    </section>
  );
}
