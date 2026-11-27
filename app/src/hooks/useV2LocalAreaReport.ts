import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  findV2ReportsByDatasetIndependentKey,
  isNoLocalAreaDatasetRefusal,
  localAreaBreakdownOfReport,
  localAreaReportsOf,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { listV2ReportRuns, rerunV2Report } from '@/api/v2ReportRuns';
import {
  fetchV2Report,
  isV2ReportRunning,
  type V2EconomyReportItem,
  type V2ReportItem,
} from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { clockProgress } from '@/components/flagship/report/RunProgress';
import {
  UK_LOCAL_AREA_BREAKDOWN_DURATION_MS,
  UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS,
} from '@/constants/calculationDurations';
import type { UKLocalAreaBreakdownState } from '@/hooks/useUKLocalAreaBreakdown';
import { localAreaRunToShow, onVersions } from '@/libs/flagship/localAreaReportRun';

/** How often a calculating local-area report is read again. */
const POLL_INTERVAL_MS = 3000;

const TIME_LIMIT_MESSAGE =
  'The local-area impacts are taking much longer than expected. They may still finish on the server: retry to check again.';
const FAILED_MESSAGE = 'The calculation failed.';
const MISSING_AREAS_MESSAGE =
  'The local-area report finished without its constituency and local authority impacts.';
const NOT_ECONOMY_MESSAGE = 'API v1 answered a local-area report that is not an economy report.';
const NO_RUN_MESSAGE = 'API v1 answered the local-area report without a run.';

/** Something the tab does for the reader, which fails with Retry. */
type LocalAreaAction =
  /** Run the local-area report again on the current versions. */
  | { kind: 'rerun_local_area'; reportId: string }
  /** Run the national report again, then its local-area report, on the current versions. */
  | { kind: 'rerun_both' };

/**
 * Where a national report's local areas are, as the query cache holds
 * it, shared by every view of the report: a local-area run to follow, or
 * why there is none.
 */
type LocalAreaLocation =
  /** This local-area report's run, followed since `followedSince` (epoch ms), for the time limit. */
  | { kind: 'run'; reportId: string; runId: string; followedSince: number }
  /** The national run is on older versions than API v1 runs now, and no local-area run is on them. */
  | { kind: 'older_versions' }
  /** The release gives local areas no dataset of their own, so the national result holds them. */
  | { kind: 'no_local_area_dataset' }
  /** A re-run the reader asked for is on its way, since `since` (epoch ms). */
  | { kind: 'rerunning'; since: number }
  /** A re-run the reader asked for failed. */
  | { kind: 'action_failed'; message: string; action: LocalAreaAction };

/** Why the tab shows no local-area run, and what it offers instead. */
export type V2LocalAreaBlock =
  /**
   * The national run is on older versions than API v1 runs now, and no
   * local-area run is on them: local areas are calculated only on the
   * current versions. `rerun` runs the national report and then its
   * local-area report again on them; null where the page offers no re-run.
   */
  | { reason: 'older_versions'; rerun: (() => void) | null }
  /** The release gives local areas no dataset of their own: the national result's areas are all there is. */
  | { reason: 'no_local_area_dataset' };

export interface V2LocalAreaReportInput {
  /** The national economy report whose results the page shows; null before it is read. */
  national: V2EconomyReportItem | null;
  /** Whether the Local areas tab is open: nothing is searched for or created before. */
  enabled: boolean;
  /**
   * Runs the national report again on the current versions and has the
   * page follow its new run; absent where the page offers no re-run.
   */
  rerunNationalReport?: () => Promise<unknown>;
}

export interface V2LocalAreaReportState {
  /** The local-area run as the local-area panel and maps read it. */
  breakdown: UKLocalAreaBreakdownState;
  /** Why no local-area run is shown; null when one is, or is on its way. */
  blocked: V2LocalAreaBlock | null;
}

const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : FAILED_MESSAGE;

/** Follows a report's run, as a create or re-run answered it. */
function followRunOf(report: Pick<V2ReportItem, 'id' | 'run'>): LocalAreaLocation {
  if (!report.run) {
    throw new Error(NO_RUN_MESSAGE);
  }
  return { kind: 'run', reportId: report.id, runId: report.run.id, followedSince: Date.now() };
}

/**
 * Finds the local-area run to show beside a national report's run: a run
 * on the national run's versions of a local-area report the search by
 * `dataset_independent_key` finds (localAreaRunToShow). Without one, a
 * national run on the current versions creates the local-area report,
 * which the simulation service joins to the existing report of the same
 * definition and its run on those versions, or starts; a national run on
 * older versions creates nothing, since local areas calculate only on the
 * current versions.
 */
async function locateLocalAreaRun(
  national: V2EconomyReportItem & { run: NonNullable<V2EconomyReportItem['run']> }
): Promise<LocalAreaLocation> {
  const countryId = national.country_id;
  const candidates = national.dataset_independent_key
    ? localAreaReportsOf(
        await findV2ReportsByDatasetIndependentKey(countryId, national.dataset_independent_key)
      )
    : [];
  const reportsWithRuns = await Promise.all(
    candidates.map(async (report) => {
      const runList = await listV2ReportRuns(countryId, report.id);
      return { reportId: report.id, runs: runList.kind === 'budget_window' ? [] : runList.items };
    })
  );
  const shown = localAreaRunToShow(reportsWithRuns, national.run);
  if (shown) {
    return {
      kind: 'run',
      reportId: shown.reportId,
      runId: shown.run.id,
      followedSince: Date.now(),
    };
  }
  if (!onVersions(national.run, national.current_versions)) {
    return { kind: 'older_versions' };
  }
  try {
    return followRunOf(await submitV2LocalAreaReport(national));
  } catch (error) {
    if (isNoLocalAreaDatasetRefusal(error)) {
      return { kind: 'no_local_area_dataset' };
    }
    throw error;
  }
}

/** The query key of a national run's local-area location: one per national report and run. */
export function v2LocalAreaReportQueryKey(countryId: string, reportId: string, runId: string) {
  return ['v2-local-area-report', countryId, reportId, runId] as const;
}

const doNothing = () => {};

/**
 * A UK-wide or nation report's local areas on the detailed-save routes,
 * from its local-area report: a separate report created with
 * `data_source: "local_area_dataset"`, which shares the national report's
 * `dataset_independent_key`. Nothing is sent until `enabled` (the Local
 * areas tab opens); then the local-area run on the national run's versions
 * is found, or the local-area report created (locateLocalAreaRun), and
 * read by its run every 3 s while it calculates. Its progress follows the
 * clock, and it fails with Retry once it has calculated for longer than
 * UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS while this page followed it.
 * Retry runs a failed local-area report again: an ordinary re-run, on the
 * current versions. Every view of the national report shares the search,
 * the create and the reads through their query keys.
 */
export function useV2LocalAreaReport({
  national,
  enabled,
  rerunNationalReport,
}: V2LocalAreaReportInput): V2LocalAreaReportState {
  const queryClient = useQueryClient();
  const nationalRun = national?.status === 'succeeded' ? national.run : null;
  const countryId = national?.country_id ?? '';
  const locateKey = v2LocalAreaReportQueryKey(countryId, national?.id ?? '', nationalRun?.id ?? '');
  const active = enabled && !!national && !!nationalRun;

  const locate = useQuery({
    queryKey: locateKey,
    queryFn: () => locateLocalAreaRun({ ...national!, run: nationalRun! }),
    enabled: active,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const location = locate.data;
  const following = location?.kind === 'run' ? location : null;
  const pastTimeLimit = (followedSince: number) =>
    Date.now() - followedSince > UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS;

  const read = useQuery({
    queryKey: [
      'v2-local-area-report-run',
      countryId,
      following?.reportId ?? '',
      following?.runId ?? '',
    ],
    queryFn: () => fetchV2Report(countryId, following!.reportId, { runId: following!.runId }),
    enabled: active && !!following,
    refetchInterval: (query) =>
      query.state.data &&
      isV2ReportRunning(query.state.data) &&
      following &&
      !pastTimeLimit(following.followedSince)
        ? POLL_INTERVAL_MS
        : false,
    // Keep polling while the tab is hidden.
    refetchIntervalInBackground: true,
    staleTime: Infinity,
    gcTime: Infinity,
    // A read that failed is tried again a few times; a run that is not there is not.
    retry: (failureCount, error) => !isV2ApiError(error, 404) && failureCount < 2,
  });

  const setLocation = (next: LocalAreaLocation) => queryClient.setQueryData(locateKey, next);
  const nationalOnCurrentVersions =
    !!national && !!nationalRun && onVersions(nationalRun, national.current_versions);

  const runAction = async (action: LocalAreaAction) => {
    setLocation({ kind: 'rerunning', since: Date.now() });
    try {
      if (action.kind === 'rerun_local_area') {
        setLocation(followRunOf(await rerunV2Report(countryId, action.reportId)));
      } else {
        // The page follows the national report's new run; this tab then
        // finds the local-area run started here on the same versions.
        await rerunNationalReport!();
        await submitV2LocalAreaReport(national!);
      }
    } catch (error) {
      setLocation({ kind: 'action_failed', message: errorMessage(error), action });
    }
  };

  const state = (
    overrides: Partial<UKLocalAreaBreakdownState> & Pick<UKLocalAreaBreakdownState, 'status'>
  ): UKLocalAreaBreakdownState => ({
    breakdown: null,
    canStart: active,
    start: doNothing,
    retry: doNothing,
    ...overrides,
  });
  const computing = (since: number | undefined) =>
    state({
      status: 'computing',
      progress:
        since === undefined
          ? undefined
          : clockProgress(Date.now() - since, UK_LOCAL_AREA_BREAKDOWN_DURATION_MS),
    });
  const unblocked = (breakdown: UKLocalAreaBreakdownState): V2LocalAreaReportState => ({
    breakdown,
    blocked: null,
  });

  if (!active) {
    return unblocked(state({ status: 'idle' }));
  }
  if (locate.isError && !location) {
    return unblocked(
      state({
        status: 'error',
        error: errorMessage(locate.error),
        retry: () => void locate.refetch(),
      })
    );
  }
  if (!location) {
    return unblocked(computing(undefined));
  }
  switch (location.kind) {
    case 'older_versions':
      return {
        breakdown: state({ status: 'idle' }),
        blocked: {
          reason: 'older_versions',
          rerun: rerunNationalReport ? () => void runAction({ kind: 'rerun_both' }) : null,
        },
      };
    case 'no_local_area_dataset':
      return { breakdown: state({ status: 'idle' }), blocked: { reason: 'no_local_area_dataset' } };
    case 'rerunning':
      return unblocked(computing(location.since));
    case 'action_failed':
      return unblocked(
        state({
          status: 'error',
          error: location.message,
          retry: () => void runAction(location.action),
        })
      );
    case 'run':
      break;
  }

  const report = read.data;
  // When the run was last read: every poll re-renders through it, even one
  // whose answer is unchanged, so the bar moves and the time limit is seen.
  const lastReadAt = read.dataUpdatedAt;
  if (!report) {
    return unblocked(
      read.isError
        ? state({
            status: 'error',
            error: errorMessage(read.error),
            retry: () => void read.refetch(),
          })
        : computing(location.followedSince)
    );
  }
  if (report.kind !== 'economy') {
    return unblocked(state({ status: 'error', error: NOT_ECONOMY_MESSAGE }));
  }
  if (isV2ReportRunning(report)) {
    if (lastReadAt - location.followedSince > UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS) {
      return unblocked(
        state({
          status: 'error',
          error: TIME_LIMIT_MESSAGE,
          retry: () => {
            setLocation({ ...location, followedSince: Date.now() });
            void read.refetch();
          },
        })
      );
    }
    const createdAt = report.run ? Date.parse(report.run.created_at) : Number.NaN;
    return unblocked(computing(Number.isNaN(createdAt) ? location.followedSince : createdAt));
  }
  if (report.status === 'succeeded') {
    const breakdown = localAreaBreakdownOfReport(report);
    return unblocked(
      breakdown
        ? state({ status: 'complete', breakdown })
        : state({
            status: 'error',
            error: MISSING_AREAS_MESSAGE,
            retry: () => void read.refetch(),
          })
    );
  }
  // Failed, or never run: an ordinary re-run calculates it on the current
  // versions, which only matches a national run on them.
  return unblocked(
    state({
      status: 'error',
      error: report.run?.error_message || FAILED_MESSAGE,
      retry: nationalOnCurrentVersions
        ? () => void runAction({ kind: 'rerun_local_area', reportId: location.reportId })
        : () => setLocation({ kind: 'older_versions' }),
    })
  );
}
