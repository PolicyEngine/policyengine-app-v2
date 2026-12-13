import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicApiClient } from '@/api/publicApi/client';
import {
  findV2ReportsByDatasetIndependentKey,
  isNoLocalAreaDatasetRefusal,
  localAreaBreakdownOfReport,
  localAreaReportsOf,
  NOT_ECONOMY_LOCAL_AREA_MESSAGE,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import {
  listV2ReportRuns,
  RerunNamedRunError,
  rerunV2Report,
  type V2PackageVersions,
} from '@/api/v2ReportRuns';
import {
  fetchV2Report,
  isV2ReportRunning,
  type V2EconomyReportItem,
  type V2ReportItem,
} from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import {
  UK_LOCAL_AREA_BREAKDOWN_DURATION_MS,
  UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS,
} from '@/constants/calculationDurations';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import type { UKLocalAreaBreakdownState } from '@/hooks/useUKLocalAreaBreakdown';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { clockProgress } from '@/libs/calculations/runProgress';
import { localAreaRunToShow, onVersions } from '@/libs/flagship/localAreaReportRun';
import { isRunOutOfDate, type RunVersions } from '@/libs/flagship/reportRunVersions';

/** How often a calculating local-area report is read again. */
export const V2_LOCAL_AREA_POLL_INTERVAL_MS = 3000;

/** The error once a local-area run has calculated past the time limit. */
export const V2_LOCAL_AREA_TIME_LIMIT_MESSAGE =
  'The local-area impacts are taking much longer than expected. They may still finish on the server: retry to check again.';
const FAILED_MESSAGE = 'The calculation failed.';
const MISSING_AREAS_MESSAGE =
  'The local-area report finished without its constituency and local authority impacts.';
const NO_RUN_MESSAGE = 'API v2 answered the local-area report without a run.';

/** Something the tab does for the reader, which fails with Retry. */
type LocalAreaAction =
  /** Run the local-area report again on the current versions. */
  | { kind: 'rerun_local_area'; reportId: string }
  /** Run the page's reports again, then the local-area report, on the current versions. */
  | { kind: 'rerun_both' };

/**
 * Where a national report's local areas are, as the query cache holds
 * it, shared by every view of the report: a local-area run to follow, or
 * why there is none.
 */
type LocalAreaLocation =
  /** This local-area report's run, followed since `followedSince` (epoch ms), for the time limit. */
  | { kind: 'run'; reportId: string; runId: string; followedSince: number }
  /** The national run is on older versions than API v2 runs now, and no local-area run is on them. */
  | { kind: 'older_versions' }
  /** The release gives local areas no dataset of their own, so the national result holds them. */
  | { kind: 'no_local_area_dataset' }
  /**
   * A re-run the reader asked for, since `since` (epoch ms). `posted` once
   * its requests were accepted, from when a failure of the page's re-run
   * is this action's.
   */
  | { kind: 'rerunning'; since: number; action: LocalAreaAction; posted: boolean }
  /** A re-run the reader asked for failed. */
  | { kind: 'action_failed'; message: string; action: LocalAreaAction };

/** Why the tab shows no local-area run, and what it offers instead. */
export type V2LocalAreaBlock =
  /**
   * The national run is on older versions than API v2 runs now, and no
   * local-area run is on them: local areas are calculated only on the
   * current versions. `rerun` runs the page's reports and then the
   * local-area report again on them; null where the page offers no re-run,
   * or the reader may not run its report again (a reader of someone
   * else's shared report).
   */
  | { reason: 'older_versions'; rerun: (() => void) | null }
  /** The release gives local areas no dataset of their own: the national result's areas are all there is. */
  | { reason: 'no_local_area_dataset' };

export interface V2LocalAreaReportInput {
  /** The national economy report whose results the page shows; null before it is read. */
  national: V2EconomyReportItem | null;
  /**
   * Whether the Local areas tab is open. Nothing is searched for, created
   * or read while it is not; what was found stays shown.
   */
  enabled: boolean;
  /**
   * The page's re-run of its reports (ReportRerunContext); absent where the
   * page offers none. It is offered only when its `canRerun` is true.
   */
  nationalRerun?: ReportRerun | null;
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

/** A report as a create or re-run answers it, with the run it ended on. */
type AnsweredReport = Pick<V2ReportItem, 'id'> & { run: (RunVersions & { id: string }) | null };

/**
 * Follows the run a create or re-run answered (or a refused re-run named),
 * when it is on the national run's versions. A run on other versions is
 * never shown beside the national run: a create or re-run answering one
 * means API v2 moved to a newer release after the page read the national
 * report, and a refused re-run may name any run of the report under way.
 * The tab then offers the older-versions notice.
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
 * current versions. A budget window's year, read as an economy report,
 * carries the window's key, which no local-area report shares: the search
 * finds none, so the year's local-area report is created (or joined) on
 * the current versions, and beside an older window run none is found.
 */
async function locateLocalAreaRun(
  national: NationalReportWithRun,
  client: PublicApiClient
): Promise<LocalAreaLocation> {
  const countryId = national.country_id;
  const candidates = national.dataset_independent_key
    ? localAreaReportsOf(
        await findV2ReportsByDatasetIndependentKey(
          countryId,
          national.dataset_independent_key,
          client
        )
      )
    : [];
  const reportsWithRuns = await Promise.all(
    candidates.map(async (report) => {
      const runList = await listV2ReportRuns(countryId, report.id, client);
      return { reportId: report.id, runs: runList.kind === 'budget_window' ? [] : runList.items };
    })
  );
  const chosenRun = localAreaRunToShow(reportsWithRuns, national.run);
  if (chosenRun) {
    return {
      kind: 'run',
      reportId: chosenRun.reportId,
      runId: chosenRun.run.id,
      followedSince: Date.now(),
    };
  }
  if (isRunOutOfDate(national.run, national.current_versions)) {
    return { kind: 'older_versions' };
  }
  try {
    return followAnsweredRun(await submitV2LocalAreaReport(national, client), national.run);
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

/** The two queries' keys: where a national run's local areas are, and a read of the run followed. */
const localAreaQueryKeys = {
  location: (countryId: string, nationalReportId: string, nationalRunId: string) =>
    ['v2-local-area-report', countryId, nationalReportId, nationalRunId] as const,
  // Following a run afresh (Retry after the time limit) reads it under a new key.
  read: (countryId: string, followed: { reportId: string; runId: string; followedSince: number }) =>
    [
      'v2-local-area-report-run',
      countryId,
      followed.reportId,
      followed.runId,
      followed.followedSince,
    ] as const,
};

const NOTHING_FOLLOWED = { reportId: '', runId: '', followedSince: 0 };

const doNothing = () => {};

/**
 * A UK-wide or nation report's local areas on the API v2 routes,
 * from its local-area report: a separate report created with
 * `data_source: "local_area_dataset"`, which shares the national report's
 * `dataset_independent_key`. Nothing is sent while `enabled` is false (the
 * Local areas tab is not open), but what was found stays shown. Once
 * enabled, the local-area run on the national run's versions is found, or
 * the local-area report created (locateLocalAreaRun), and read by its run
 * every 3 s while it calculates. Its progress follows the clock, and it
 * fails with Retry on the first read after it has calculated for longer
 * than UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS while this page followed it;
 * Retry follows it afresh. Retry runs a failed local-area report again: an
 * ordinary re-run, on the current versions; beside a national run on older
 * versions it shows the older-versions notice instead, since a re-run
 * would land on other versions. While a re-run the reader asked for is on
 * its way, the bar follows the clock and fails with Retry past the same
 * limit; a re-run of both that the page no longer runs is offered again.
 * Every request goes as the
 * page's reader (useV2ReportClient), so API v2 records the runs as theirs.
 * Every view of the national report shares the search, the create and the
 * reads through their query keys.
 */
export function useV2LocalAreaReport({
  national,
  enabled,
  nationalRerun,
}: V2LocalAreaReportInput): V2LocalAreaReportState {
  const queryClient = useQueryClient();
  const client = useV2ReportClient();
  const nationalRun = national?.status === 'succeeded' ? national.run : null;
  // Only a reader who may run the page's report again (its saved report's
  // owner) is offered the re-run of it and its local areas.
  const offeredRerun = nationalRerun?.canRerun ? nationalRerun : null;
  const countryId = national?.country_id ?? '';
  const locationKey = localAreaQueryKeys.location(
    countryId,
    national?.id ?? '',
    nationalRun?.id ?? ''
  );
  // The national report has a run that succeeded, which local areas are matched to.
  const nationalHasRun = !!national && !!nationalRun;

  const locate = useQuery({
    queryKey: locationKey,
    queryFn: () => locateLocalAreaRun({ ...national!, run: nationalRun! }, client),
    enabled: enabled && nationalHasRun,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const location = nationalHasRun ? locate.data : undefined;
  const following = location?.kind === 'run' ? location : null;

  const read = useQuery({
    queryKey: localAreaQueryKeys.read(countryId, following ?? NOTHING_FOLLOWED),
    queryFn: async (): Promise<LocalAreaRead> => {
      const report = await fetchV2Report(countryId, following!.reportId, {
        runId: following!.runId,
        client,
      });
      return {
        report,
        pastTimeLimit:
          isV2ReportRunning(report) &&
          Date.now() - following!.followedSince > UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS,
      };
    },
    enabled: enabled && !!following,
    refetchInterval: (query) => {
      const lastRead = query.state.data;
      return lastRead && isV2ReportRunning(lastRead.report) && !lastRead.pastTimeLimit
        ? V2_LOCAL_AREA_POLL_INTERVAL_MS
        : false;
    },
    // Keep polling while the browser tab is hidden.
    refetchIntervalInBackground: true,
    staleTime: Infinity,
    gcTime: Infinity,
    // A read that failed is tried again a few times; a run that is not there is not.
    retry: (failureCount, error) => !isV2ApiError(error, 404) && failureCount < 2,
  });
  const readReport = following ? read.data?.report : undefined;
  // Built once per read, so the maps' memos hold between renders.
  const completedBreakdown = useMemo(
    () => (readReport?.kind === 'economy' ? localAreaBreakdownOfReport(readReport) : null),
    [readReport]
  );

  // While the tab waits on a re-run, nothing it reads changes: a clock
  // draws it again, so the bar moves and the time limit is seen.
  const waitingOnRerun = enabled && location?.kind === 'rerunning';
  const [, setClockTick] = useState(0);
  useEffect(() => {
    if (!waitingOnRerun) {
      return undefined;
    }
    const clock = setInterval(
      () => setClockTick((tick) => tick + 1),
      V2_LOCAL_AREA_POLL_INTERVAL_MS
    );
    return () => clearInterval(clock);
  }, [waitingOnRerun]);

  const setLocation = (next: LocalAreaLocation) => queryClient.setQueryData(locationKey, next);
  const nationalOnCurrentVersions =
    !!national && !!nationalRun && !isRunOutOfDate(nationalRun, national.current_versions);

  /**
   * Runs a local-area report again and answers the run it ended on. When
   * API v2 refuses the re-run but names a run (one already under way, or
   * one it created but could not answer with), that run is read, so its
   * versions are checked as any answered run's are.
   */
  const rerunLocalAreaReport = async (reportId: string) => {
    try {
      return await rerunV2Report(countryId, reportId, {}, client);
    } catch (error) {
      if (!(error instanceof RerunNamedRunError)) {
        throw error;
      }
      return fetchV2Report(countryId, reportId, { runId: error.runId, client });
    }
  };

  const runAction = async (action: LocalAreaAction) => {
    const since = Date.now();
    setLocation({ kind: 'rerunning', since, action, posted: false });
    try {
      if (action.kind === 'rerun_local_area') {
        setLocation(followAnsweredRun(await rerunLocalAreaReport(action.reportId), nationalRun!));
      } else {
        // The page re-runs its reports and follows their new runs; this tab
        // then finds the local-area run started here on the same versions.
        await nationalRerun!.rerun({ force: false });
        await submitV2LocalAreaReport(national!, client);
        setLocation({ kind: 'rerunning', since, action, posted: true });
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
    canStart: nationalHasRun,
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

  if (!nationalHasRun) {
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
    // Hidden before anything was found: nothing to show, and nothing on its way.
    return withoutBlock(enabled ? computingState(undefined) : breakdownState({ status: 'idle' }));
  }
  switch (location.kind) {
    case 'older_versions':
      return {
        breakdown: breakdownState({ status: 'idle' }),
        blocked: {
          reason: 'older_versions',
          rerun: offeredRerun ? () => void runAction({ kind: 'rerun_both' }) : null,
        },
      };
    case 'no_local_area_dataset':
      return {
        breakdown: breakdownState({ status: 'idle' }),
        blocked: { reason: 'no_local_area_dataset' },
      };
    case 'rerunning': {
      const { action } = location;
      const retryAction = () => void runAction(action);
      if (action.kind === 'rerun_both' && location.posted) {
        const pageRerunState = nationalRerun?.state;
        if (pageRerunState?.status === 'failed') {
          return withoutBlock(
            breakdownState({ status: 'error', error: pageRerunState.message, retry: retryAction })
          );
        }
        // Nothing under way on this page, for example on a later visit:
        // the re-run ended without a new national run shown, so offer it again.
        if (pageRerunState?.status !== 'running') {
          return {
            breakdown: breakdownState({ status: 'idle' }),
            blocked: { reason: 'older_versions', rerun: offeredRerun ? retryAction : null },
          };
        }
      }
      if (Date.now() - location.since > UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS) {
        return withoutBlock(
          breakdownState({
            status: 'error',
            error: V2_LOCAL_AREA_TIME_LIMIT_MESSAGE,
            retry: retryAction,
          })
        );
      }
      return withoutBlock(computingState(location.since));
    }
    case 'action_failed': {
      const { action } = location;
      return withoutBlock(
        breakdownState({
          status: 'error',
          error: location.message,
          retry: () => void runAction(action),
        })
      );
    }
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
    return withoutBlock(
      breakdownState({
        status: 'error',
        error: NOT_ECONOMY_LOCAL_AREA_MESSAGE,
        retry: () => void read.refetch(),
      })
    );
  }
  if (isV2ReportRunning(report)) {
    if (pastTimeLimit) {
      return withoutBlock(
        breakdownState({
          status: 'error',
          error: V2_LOCAL_AREA_TIME_LIMIT_MESSAGE,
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
