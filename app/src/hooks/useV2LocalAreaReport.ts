import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  findV2ReportsByDatasetIndependentKey,
  isNoLocalAreaDatasetRefusal,
  localAreaBreakdownOfReport,
  localAreaReportsOf,
  NOT_ECONOMY_LOCAL_AREA_MESSAGE,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { listV2ReportRuns, rerunV2Report, type V2PackageVersions } from '@/api/v2ReportRuns';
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

type NationalReportWithRun = V2EconomyReportItem & {
  run: NonNullable<V2EconomyReportItem['run']>;
};

/** A run as a create or re-run answers it: a report run, or a budget window's. */
type AnsweredReport = Pick<V2ReportItem, 'id'> & {
  run: {
    id: string;
    country_package_version: string | null;
    policyengine_version: string | null;
  } | null;
};

/**
 * Follows the run a create or re-run answered, when it is on the national
 * run's versions. A run on other versions means API v1 moved to a newer
 * release after the page read the national report, which is then on
 * older versions than local areas now calculate on.
 */
function followAnsweredRun(
  report: AnsweredReport,
  nationalVersions: V2PackageVersions
): LocalAreaLocation {
  if (!report.run) {
    throw new Error(NO_RUN_MESSAGE);
  }
  if (!onVersions(report.run, nationalVersions)) {
    return { kind: 'older_versions' };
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
async function locateLocalAreaRun(national: NationalReportWithRun): Promise<LocalAreaLocation> {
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
    return followAnsweredRun(await submitV2LocalAreaReport(national), national.run);
  } catch (error) {
    if (isNoLocalAreaDatasetRefusal(error)) {
      return { kind: 'no_local_area_dataset' };
    }
    throw error;
  }
}

/**
 * A read of the followed local-area run, and whether it came after the
 * time limit with the run still calculating: polling stops, and the error
 * shows, on the same read, so a page opened again after the limit reads
 * the run once more before it says so.
 */
interface LocalAreaRead {
  report: V2ReportItem;
  pastTimeLimit: boolean;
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
 * `dataset_independent_key`. Nothing is sent while `enabled` is false (the
 * Local areas tab is not open); then the local-area run on the national
 * run's versions is found, or the local-area report created
 * (locateLocalAreaRun), and read by its run every 3 s while it calculates.
 * Its progress follows the clock, and it fails with Retry on the first
 * read after it has calculated for longer than
 * UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS while this page followed it; Retry
 * follows it afresh. Retry runs a failed local-area report again: an
 * ordinary re-run, on the current versions. Every view of the national
 * report shares the search, the create and the reads through their query
 * keys.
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

  const read = useQuery({
    // Following a run afresh (Retry after the time limit) reads it under a new key.
    queryKey: [
      'v2-local-area-report-run',
      countryId,
      following?.reportId ?? '',
      following?.runId ?? '',
      following?.followedSince ?? 0,
    ],
    queryFn: async (): Promise<LocalAreaRead> => {
      const report = await fetchV2Report(countryId, following!.reportId, {
        runId: following!.runId,
      });
      return {
        report,
        pastTimeLimit:
          isV2ReportRunning(report) &&
          Date.now() - following!.followedSince > UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS,
      };
    },
    enabled: active && !!following,
    refetchInterval: (query) => {
      const lastRead = query.state.data;
      return lastRead && isV2ReportRunning(lastRead.report) && !lastRead.pastTimeLimit
        ? POLL_INTERVAL_MS
        : false;
    },
    // Keep polling while the browser tab is hidden.
    refetchIntervalInBackground: true,
    staleTime: Infinity,
    gcTime: Infinity,
    // A read that failed is tried again a few times; a run that is not there is not.
    retry: (failureCount, error) => !isV2ApiError(error, 404) && failureCount < 2,
  });
  const readReport = read.data?.report;
  // Built once per read, so the maps' memos hold between renders.
  const completedBreakdown = useMemo(
    () => (readReport?.kind === 'economy' ? localAreaBreakdownOfReport(readReport) : null),
    [readReport]
  );

  const setLocation = (next: LocalAreaLocation) => queryClient.setQueryData(locateKey, next);
  const nationalOnCurrentVersions =
    !!national && !!nationalRun && onVersions(nationalRun, national.current_versions);

  const runAction = async (action: LocalAreaAction) => {
    setLocation({ kind: 'rerunning', since: Date.now() });
    try {
      if (action.kind === 'rerun_local_area') {
        setLocation(
          followAnsweredRun(await rerunV2Report(countryId, action.reportId), nationalRun!)
        );
      } else {
        // The page follows the national report's new run; this tab then
        // finds the local-area run started here on the same versions.
        await rerunNationalReport!();
        await submitV2LocalAreaReport(national!);
      }
    } catch (error) {
      setLocation(
        isNoLocalAreaDatasetRefusal(error)
          ? { kind: 'no_local_area_dataset' }
          : { kind: 'action_failed', message: errorMessage(error), action }
      );
    }
  };

  const breakdownState = (
    overrides: Partial<UKLocalAreaBreakdownState> & Pick<UKLocalAreaBreakdownState, 'status'>
  ): UKLocalAreaBreakdownState => ({
    breakdown: null,
    canStart: active,
    start: doNothing,
    retry: doNothing,
    ...overrides,
  });
  /** Calculating since `since` (epoch ms), as of `now`; no estimate before anything is known. */
  const computingState = (since: number | undefined, now = Date.now()) =>
    breakdownState({
      status: 'computing',
      progress:
        since === undefined
          ? undefined
          : clockProgress(now - since, UK_LOCAL_AREA_BREAKDOWN_DURATION_MS),
    });
  const withoutBlock = (breakdown: UKLocalAreaBreakdownState): V2LocalAreaReportState => ({
    breakdown,
    blocked: null,
  });

  if (!active) {
    return withoutBlock(breakdownState({ status: 'idle' }));
  }
  if (locate.isError && !location) {
    return withoutBlock(
      breakdownState({
        status: 'error',
        error: errorMessage(locate.error),
        retry: () => void locate.refetch(),
      })
    );
  }
  if (!location) {
    return withoutBlock(computingState(undefined));
  }
  switch (location.kind) {
    case 'older_versions':
      return {
        breakdown: breakdownState({ status: 'idle' }),
        blocked: {
          reason: 'older_versions',
          rerun: rerunNationalReport ? () => void runAction({ kind: 'rerun_both' }) : null,
        },
      };
    case 'no_local_area_dataset':
      return {
        breakdown: breakdownState({ status: 'idle' }),
        blocked: { reason: 'no_local_area_dataset' },
      };
    case 'rerunning':
      return withoutBlock(computingState(location.since));
    case 'action_failed':
      return withoutBlock(
        breakdownState({
          status: 'error',
          error: location.message,
          retry: () => void runAction(location.action),
        })
      );
    case 'run':
      break;
  }

  if (!read.data) {
    return withoutBlock(
      read.isError
        ? breakdownState({
            status: 'error',
            error: errorMessage(read.error),
            retry: () => void read.refetch(),
          })
        : computingState(location.followedSince)
    );
  }
  const { report, pastTimeLimit } = read.data;
  if (report.kind !== 'economy') {
    return withoutBlock(breakdownState({ status: 'error', error: NOT_ECONOMY_LOCAL_AREA_MESSAGE }));
  }
  if (isV2ReportRunning(report)) {
    if (pastTimeLimit) {
      return withoutBlock(
        breakdownState({
          status: 'error',
          error: TIME_LIMIT_MESSAGE,
          retry: () => setLocation({ ...location, followedSince: Date.now() }),
        })
      );
    }
    // As of the newest read: every poll re-renders through its time, even
    // one whose answer is unchanged, so the bar moves.
    const createdAt = report.run ? Date.parse(report.run.created_at) : Number.NaN;
    return withoutBlock(
      computingState(
        Number.isNaN(createdAt) ? location.followedSince : createdAt,
        read.dataUpdatedAt
      )
    );
  }
  if (report.status === 'succeeded') {
    return withoutBlock(
      completedBreakdown
        ? breakdownState({ status: 'complete', breakdown: completedBreakdown })
        : breakdownState({
            status: 'error',
            error: MISSING_AREAS_MESSAGE,
            retry: () => void read.refetch(),
          })
    );
  }
  // Failed, or never run: an ordinary re-run calculates it on the current
  // versions, which only matches a national run on them.
  return withoutBlock(
    breakdownState({
      status: 'error',
      error: report.run?.error_message || FAILED_MESSAGE,
      retry: nationalOnCurrentVersions
        ? () => void runAction({ kind: 'rerun_local_area', reportId: location.reportId })
        : () => setLocation({ kind: 'older_versions' }),
    })
  );
}
