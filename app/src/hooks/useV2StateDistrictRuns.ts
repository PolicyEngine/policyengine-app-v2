import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { PublicApiClient } from '@/api/publicApi/client';
import type { V2PackageVersions } from '@/api/v2ReportRuns';
import { fetchV2Report, isV2ReportRunning, type V2EconomyReportItem } from '@/api/v2Reports';
import {
  NOT_ECONOMY_STATE_REPORT_MESSAGE,
  stateReportDistricts,
  submitV2StateReport,
} from '@/api/v2StateDistrictReports';
import { isV2ApiError } from '@/api/v2UserClient';
import {
  US_SOCIETY_WIDE_DURATION_MS,
  US_STATE_DISTRICT_RUN_TIME_LIMIT_MS,
  US_STATE_SOCIETY_WIDE_DURATION_MS,
} from '@/constants/calculationDurations';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useRegions } from '@/hooks/useRegions';
import {
  STATE_RUN_TIME_LIMIT_MESSAGE,
  useMergedDistricts,
  type StateDistrictRuns,
} from '@/hooks/useStateDistrictRuns';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { clockProgress } from '@/libs/calculations/runProgress';
import { onVersions } from '@/libs/flagship/localAreaReportRun';
import { isRunOutOfDate } from '@/libs/flagship/reportRunVersions';
import type { USCongressionalDistrictBreakdownItem } from '@/types/metadata/ReportOutputSocietyWideByCongressionalDistrict';
import { createConcurrencyLimit, type ConcurrencyLimit } from '@/utils/concurrencyLimit';
import { getUSStates } from '@/utils/regionStrategies';

type District = USCongressionalDistrictBreakdownItem;

/**
 * API v2 requests the state reports keep in flight per browser tab,
 * counting creates and reads: 51 states at once would start more runs
 * than API v2 calculates at once, and those past its limit only queue.
 */
export const V2_STATE_REPORT_REQUEST_CONCURRENCY = 4;

/** How often a state report still calculating is read again: 51 states make about 10 requests a second. */
export const V2_STATE_REPORT_POLL_INTERVAL_MS = 5000;

// The panel puts the state's name before these, so they name no state.
const FAILED_MESSAGE = 'The calculation failed';
const NO_DISTRICTS_MESSAGE = 'The result has no congressional districts.';
const NO_RUN_MESSAGE = 'API v2 answered the state report without a run.';
const RERUN_TIME_LIMIT_MESSAGE =
  'The re-run is taking much longer than expected. It may still finish on the server: retry to ask for it again.';

const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : FAILED_MESSAGE;

/** Why the Districts tab shows no state reports, and what it offers instead. */
export type V2StateDistrictBlock = {
  /**
   * The nationwide run is on older versions than API v2 runs now, or API
   * v2 answered a state's run on other versions than the nationwide
   * run's: district impacts are calculated only on the current versions,
   * beside a nationwide run on them. `rerun` runs the page's report again
   * and then asks for each state's report; null where the page offers no
   * re-run, or the reader may not run its report again (a reader of
   * someone else's shared report).
   */
  reason: 'older_versions';
  rerun: (() => void) | null;
};

export interface V2StateDistrictRunsInput {
  /** The nationwide economy report whose results the page shows; null for none, which asks for nothing. */
  national: V2EconomyReportItem | null;
  /**
   * Whether the Districts tab is open. Nothing is created or read while it
   * is not, apart from the re-run of the report and its districts the
   * reader asked for; what was answered stays shown.
   */
  enabled: boolean;
  /**
   * The page's re-run of its report (ReportRerunContext); absent where the
   * page offers none. It is offered only when its `canRerun` is true.
   */
  nationalRerun?: ReportRerun | null;
}

export interface V2StateDistrictRunsState {
  /** The states' reports as the compute panel and the map read them. */
  runs: StateDistrictRuns;
  /** Why no state report is shown; null when they are, or are on their way. */
  blocked: V2StateDistrictBlock | null;
}

/** A state's report as its create request answered it. */
type StateReportLocation =
  /** Its run, on the nationwide run's versions, followed since `followedSince` (epoch ms) for the time limit. */
  | { kind: 'run'; report: V2EconomyReportItem; followedSince: number }
  /** Its run is on other versions than the nationwide run's. */
  | { kind: 'other_versions' };

/** A read of a state report's run, and whether it came past the time limit with the run still calculating. */
interface StateReportRead {
  report: V2EconomyReportItem;
  pastTimeLimit: boolean;
}

/** The re-run of the page's report and then its states that the reader asked for, as the query cache holds it. */
type RerunWithStates =
  /** Asked for at `since` (epoch ms); `posted` once the page's re-run and the states' requests were accepted. */
  | { kind: 'rerunning'; since: number; posted: boolean }
  /** The page's re-run was refused. */
  | { kind: 'failed'; message: string };

/** The nationwide report and run a query belongs to, so another year or run asks afresh. */
type NationalKey = readonly [countryId: string, nationalReportId: string, nationalRunId: string];

/** The queries' keys, one set per nationwide report and run. */
const stateReportKeys = {
  /** Every state's create, to cancel those still waiting. */
  locations: (national: NationalKey) => ['v2-state-district-report', ...national] as const,
  location: (national: NationalKey, state: string) =>
    [...stateReportKeys.locations(national), state] as const,
  /** Every state's reads, to cancel those still waiting. */
  reads: (national: NationalKey) => ['v2-state-district-report-run', ...national] as const,
  // Following a run afresh (Retry after the time limit) reads it under a new key.
  read: (
    national: NationalKey,
    state: string,
    followed: { reportId: string; runId: string; followedSince: number }
  ) =>
    [
      ...stateReportKeys.reads(national),
      state,
      followed.reportId,
      followed.runId,
      followed.followedSince,
    ] as const,
  rerun: (national: NationalKey) => ['v2-state-district-rerun', ...national] as const,
};

const NOTHING_FOLLOWED = { reportId: '', runId: '', followedSince: 0 };

/** One limit per query client, so per browser tab, shared by every view. */
const requestLimits = new WeakMap<QueryClient, ConcurrencyLimit>();

function requestLimitFor(queryClient: QueryClient): ConcurrencyLimit {
  let limit = requestLimits.get(queryClient);
  if (!limit) {
    limit = createConcurrencyLimit(V2_STATE_REPORT_REQUEST_CONCURRENCY);
    requestLimits.set(queryClient, limit);
  }
  return limit;
}

type DistrictRead = { districts: District[] | null } | { error: string };

/** Read each answer once, including answers that fail to normalize. */
const districtsByReport = new WeakMap<V2EconomyReportItem, DistrictRead>();

function districtsOfReport(report: V2EconomyReportItem): DistrictRead {
  if (!districtsByReport.has(report)) {
    try {
      districtsByReport.set(report, { districts: stateReportDistricts(report) });
    } catch (error) {
      districtsByReport.set(report, { error: errorMessage(error) });
    }
  }
  return districtsByReport.get(report)!;
}

type NationalReportWithRun = V2EconomyReportItem & {
  run: NonNullable<V2EconomyReportItem['run']>;
};

/**
 * Asks API v2 for a state's report (submitV2StateReport) and follows the
 * run it answers, when that run is on the nationwide run's versions. A
 * run on other versions means API v2 moved to a newer release after the
 * page read the nationwide report: its districts are never shown beside
 * the nationwide run.
 */
async function locateStateReport(
  national: NationalReportWithRun,
  stateCode: string,
  client: PublicApiClient,
  limit: ConcurrencyLimit,
  signal: AbortSignal
): Promise<StateReportLocation> {
  const report = await limit.run(() => submitV2StateReport(national, stateCode, client), signal);
  if (!report.run) {
    throw new Error(NO_RUN_MESSAGE);
  }
  if (!onVersions(report.run, national.run as V2PackageVersions)) {
    return { kind: 'other_versions' };
  }
  return { kind: 'run', report, followedSince: Date.now() };
}

/** Where one state stands. */
type StateStanding =
  /** Nothing answered yet, or asked for again. */
  | { kind: 'waiting' }
  /** Its run calculates, since `since`, as of `asOf` (epoch ms). */
  | { kind: 'computing'; since: number; asOf: number }
  | { kind: 'in'; districts: District[] }
  | { kind: 'no-districts' }
  /** Its request or run failed; `retry` asks again. */
  | { kind: 'failed'; error: string; retry: () => void }
  | { kind: 'other_versions' };

const doNothing = () => {};

const NO_STATES: string[] = [];

const NO_STATE_OPTIONS: ReturnType<typeof getUSStates> = [];

/**
 * A US nationwide report's congressional districts on the API v2 routes,
 * from one API v2 report per state (the 50 states and DC) with the
 * nationwide report's policies, dynamics and year, as useStateDistrictRuns
 * gives them from API v1 reports on the API v1 routes. Nothing is sent
 * while `enabled` is false (the Districts tab is not open), and the
 * requests still waiting for a place in flight are dropped, but what was
 * answered stays shown; the re-run below is the one exception. Once
 * enabled, each state's report is created or found again by its
 * definition (`POST /v2/reports`), at most four requests in flight per
 * browser tab, and a state still calculating is read by its run every 5 s. A state's progress follows the clock; one
 * still calculating on the first read after US_STATE_DISTRICT_RUN_TIME_LIMIT_MS
 * fails with Retry, which reads the same run afresh. A failed run, or a
 * refused create, offers Retry, which asks for the state's report again
 * (a new run after a failed one); a failed read reads again.
 *
 * District impacts are calculated only on the current versions: beside a
 * nationwide run on older versions nothing is asked for, and the tab says
 * so, as it does when a state's run is answered on other versions than
 * the nationwide run's. The report's owner is offered the page's re-run
 * (`nationalRerun`), after which every state's report is asked for on
 * the new versions. Every request goes as the page's reader
 * (useV2ReportClient). Every view of the report shares the creates and
 * reads through their query keys, and a view that stops asking drops the
 * requests still waiting for all of them: only the Districts tab asks.
 */
export function useV2StateDistrictRuns({
  national,
  enabled,
  nationalRerun,
}: V2StateDistrictRunsInput): V2StateDistrictRunsState {
  const queryClient = useQueryClient();
  const client = useV2ReportClient();
  const limit = requestLimitFor(queryClient);
  const { data: regions } = useRegions('us');
  const nationalRun = national?.status === 'succeeded' ? national.run : null;
  const hasNationalRun = !!national && !!nationalRun;
  // Without a nationwide run (every page but an API v2 report page's
  // nationwide report) there are no states, and so no queries.
  const states = useMemo(
    () => (hasNationalRun ? getUSStates(regions ?? []) : NO_STATE_OPTIONS),
    [hasNationalRun, regions]
  );
  const totalStates = states.length;

  const countryId = national?.country_id ?? '';
  const nationalReportId = national?.id ?? '';
  const nationalRunId = nationalRun?.id ?? '';
  const nationalKey: NationalKey = [countryId, nationalReportId, nationalRunId];
  const nationalOutOfDate =
    hasNationalRun && isRunOutOfDate(nationalRun, national.current_versions);
  // States are asked for only beside a nationwide run on the current versions.
  const canAsk = hasNationalRun && !nationalOutOfDate && totalStates > 0;
  // A state answered on other versions shows the older-versions notice, so
  // the states still waiting are not asked for. Read from the cache, which
  // holds each answer before the queries below draw this view again.
  const anyAnsweredOnOtherVersions = states.some(
    (state) =>
      queryClient.getQueryData<StateReportLocation>(
        stateReportKeys.location(nationalKey, state.value)
      )?.kind === 'other_versions'
  );
  const asking = enabled && canAsk && !anyAnsweredOnOtherVersions;
  // Only a reader who may run the page's report again (its saved report's
  // owner) is offered the re-run of it and its districts.
  const offeredRerun = nationalRerun?.canRerun ? nationalRerun : null;

  // Turning a query off sends nothing new, but leaves the requests waiting
  // for a place in flight: cancelling them takes them out of the queue.
  // Each comes back when the tab opens again.
  useEffect(() => {
    if (asking) {
      return;
    }
    const key: NationalKey = [countryId, nationalReportId, nationalRunId];
    void queryClient.cancelQueries({ queryKey: stateReportKeys.locations(key) });
    void queryClient.cancelQueries({ queryKey: stateReportKeys.reads(key) });
  }, [asking, queryClient, countryId, nationalReportId, nationalRunId]);

  const rerunKey = stateReportKeys.rerun(nationalKey);
  // Set by the re-run in the query cache, so every view of the report follows it.
  const { data: rerunWithStates = null } = useQuery<RerunWithStates | null>({
    queryKey: rerunKey,
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const locations = useQueries({
    queries: states.map((state) => ({
      queryKey: stateReportKeys.location(nationalKey, state.value),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        locateStateReport({ ...national!, run: nationalRun! }, state.value, client, limit, signal),
      enabled: asking,
      retry: false,
      staleTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const reads = useQueries({
    queries: states.map((state, index) => {
      const location = locations[index].data;
      const followed =
        location?.kind === 'run' && isV2ReportRunning(location.report) ? location : null;
      return {
        queryKey: stateReportKeys.read(
          nationalKey,
          state.value,
          followed
            ? {
                reportId: followed.report.id,
                runId: followed.report.run?.id ?? '',
                followedSince: followed.followedSince,
              }
            : NOTHING_FOLLOWED
        ),
        queryFn: async ({ signal }: { signal: AbortSignal }): Promise<StateReportRead> => {
          const report = await limit.run(
            () =>
              fetchV2Report(countryId, followed!.report.id, {
                runId: followed!.report.run?.id,
                client,
              }),
            signal
          );
          if (report.kind !== 'economy') {
            throw new Error(NOT_ECONOMY_STATE_REPORT_MESSAGE);
          }
          return {
            report,
            pastTimeLimit:
              isV2ReportRunning(report) &&
              Date.now() - followed!.followedSince > US_STATE_DISTRICT_RUN_TIME_LIMIT_MS,
          };
        },
        enabled: asking && !!followed,
        refetchInterval: (query: { state: { data?: StateReportRead } }) => {
          const lastRead = query.state.data;
          return lastRead && isV2ReportRunning(lastRead.report) && !lastRead.pastTimeLimit
            ? V2_STATE_REPORT_POLL_INTERVAL_MS
            : false;
        },
        // Keep polling while the browser tab is hidden.
        refetchIntervalInBackground: true,
        staleTime: Infinity,
        gcTime: Infinity,
        // A read that failed is tried again a few times; a run that is not there is not.
        retry: (failureCount: number, error: Error) =>
          !isV2ApiError(error, 404) && failureCount < 2,
      };
    }),
  });

  // While the tab waits on the page's re-run, nothing it reads changes: a
  // clock draws it again, so the bar moves and the time limit is seen. It
  // stops once the re-run ended without a new nationwide run shown.
  const waitingOnRerun =
    enabled &&
    rerunWithStates?.kind === 'rerunning' &&
    !(rerunWithStates.posted && nationalRerun?.state.status !== 'running');
  const [, setClockTick] = useState(0);
  useEffect(() => {
    if (!waitingOnRerun) {
      return undefined;
    }
    const clock = setInterval(
      () => setClockTick((tick) => tick + 1),
      V2_STATE_REPORT_POLL_INTERVAL_MS
    );
    return () => clearInterval(clock);
  }, [waitingOnRerun]);

  const standings: StateStanding[] = states.map((state, index): StateStanding => {
    const located = locations[index];
    // Asks for the state's report again from nothing, so a request dropped
    // when the tab hides leaves no earlier answer to show, and is sent
    // again when it opens.
    const askAgain = () =>
      void queryClient.resetQueries(
        { queryKey: stateReportKeys.location(nationalKey, state.value), exact: true },
        { cancelRefetch: false }
      );
    // A state asked for again waits for its new answer.
    if (located.isFetching) {
      return { kind: 'waiting' };
    }
    if (located.isError) {
      return {
        kind: 'failed',
        error: errorMessage(located.error),
        retry: askAgain,
      };
    }
    const location = located.data;
    if (!location) {
      return { kind: 'waiting' };
    }
    if (location.kind === 'other_versions') {
      return { kind: 'other_versions' };
    }
    const read = reads[index];
    if (!read.data && read.isError && !read.isFetching) {
      return {
        kind: 'failed',
        error: errorMessage(read.error),
        retry: () => void read.refetch({ cancelRefetch: false }),
      };
    }
    const report = read.data?.report ?? location.report;
    if (isV2ReportRunning(report)) {
      if (read.data?.pastTimeLimit) {
        const locationKey = stateReportKeys.location(nationalKey, state.value);
        return {
          kind: 'failed',
          error: STATE_RUN_TIME_LIMIT_MESSAGE,
          retry: () =>
            queryClient.setQueryData<StateReportLocation>(locationKey, {
              ...location,
              followedSince: Date.now(),
            }),
        };
      }
      const createdAt = report.run ? Date.parse(report.run.created_at) : Number.NaN;
      return {
        kind: 'computing',
        since: Number.isNaN(createdAt) ? location.followedSince : createdAt,
        asOf: read.dataUpdatedAt || Date.now(),
      };
    }
    if (report.status === 'succeeded') {
      const result = districtsOfReport(report);
      if ('error' in result) {
        return { kind: 'failed', error: result.error, retry: askAgain };
      }
      const { districts } = result;
      return districts ? { kind: 'in', districts } : { kind: 'no-districts' };
    }
    // Failed: asking again starts a new run on the current versions.
    return {
      kind: 'failed',
      error: report.run?.error_message || FAILED_MESSAGE,
      retry: askAgain,
    };
  });

  const pendingStates: string[] = [];
  const failedStates: string[] = [];
  const failedStateLabels: string[] = [];
  const calculationFailures: Array<{ label: string; error: string }> = [];
  const noDistrictStateLabels: string[] = [];
  const stateDistrictLists: Array<District[] | null> = [];
  const retries: Array<() => void> = [];
  let settledShare = 0;
  let anyUnsettled = false;
  let anyOnOtherVersions = false;

  standings.forEach((standing, index) => {
    const state = states[index];
    switch (standing.kind) {
      case 'in':
        stateDistrictLists.push(standing.districts);
        settledShare += 1;
        return;
      case 'failed':
        calculationFailures.push({ label: state.label, error: standing.error });
        failedStates.push(state.value);
        failedStateLabels.push(state.label);
        retries.push(standing.retry);
        settledShare += 1;
        return;
      case 'no-districts':
        noDistrictStateLabels.push(state.label);
        failedStates.push(state.value);
        failedStateLabels.push(state.label);
        settledShare += 1;
        return;
      case 'other_versions':
        anyOnOtherVersions = true;
        settledShare += 1;
        return;
      case 'computing':
        settledShare +=
          clockProgress(standing.asOf - standing.since, US_STATE_SOCIETY_WIDE_DURATION_MS) / 100;
        anyUnsettled = true;
        pendingStates.push(state.value);
        return;
      default:
        anyUnsettled = true;
        pendingStates.push(state.value);
    }
  });

  const districts = useMergedDistricts(stateDistrictLists);
  const completedCount = stateDistrictLists.length;
  const average = totalStates > 0 ? (settledShare / totalStates) * 100 : 0;

  const runsState = (
    overrides: Partial<StateDistrictRuns> & Pick<StateDistrictRuns, 'status'>
  ): StateDistrictRuns => ({
    districts: [],
    pendingStates: NO_STATES,
    failedStates: NO_STATES,
    failedStateLabels: NO_STATES,
    calculationFailures: [],
    noDistrictStateLabels: NO_STATES,
    completedCount: 0,
    totalStates,
    progress: 0,
    canStart: false,
    canRetry: false,
    start: doNothing,
    retry: doNothing,
    ...overrides,
  });

  const setRerun = (next: RerunWithStates) => queryClient.setQueryData(rerunKey, next);
  const rerunWithDistricts = async () => {
    const since = Date.now();
    setRerun({ kind: 'rerunning', since, posted: false });
    try {
      // The page re-runs its report and shows its new run; the states'
      // reports start beside it, on the same versions, and the new run's
      // Districts tab finds them again by their definitions.
      await nationalRerun!.rerun({ force: false });
      await Promise.allSettled(
        states.map((state) => limit.run(() => submitV2StateReport(national!, state.value, client)))
      );
      setRerun({ kind: 'rerunning', since, posted: true });
    } catch (error) {
      setRerun({ kind: 'failed', message: errorMessage(error) });
    }
  };
  const olderVersions = (): V2StateDistrictRunsState => ({
    runs: runsState({ status: 'idle' }),
    blocked: {
      reason: 'older_versions',
      rerun: offeredRerun ? () => void rerunWithDistricts() : null,
    },
  });
  const withoutBlock = (runs: StateDistrictRuns): V2StateDistrictRunsState => ({
    runs,
    blocked: null,
  });

  if (!national || !nationalRun) {
    return withoutBlock(runsState({ status: 'idle' }));
  }
  if (rerunWithStates?.kind === 'failed') {
    return withoutBlock(
      runsState({
        status: 'error',
        error: rerunWithStates.message,
        canRetry: true,
        retry: () => void rerunWithDistricts(),
      })
    );
  }
  if (rerunWithStates?.kind === 'rerunning') {
    const retry = () => void rerunWithDistricts();
    if (rerunWithStates.posted) {
      const pageRerunState = nationalRerun?.state;
      if (pageRerunState?.status === 'failed') {
        return withoutBlock(
          runsState({ status: 'error', error: pageRerunState.message, canRetry: true, retry })
        );
      }
      // Nothing under way on this page, for example on a later visit: the
      // re-run ended without a new nationwide run shown, so offer it again.
      if (pageRerunState?.status !== 'running') {
        return olderVersions();
      }
    }
    const elapsed = Date.now() - rerunWithStates.since;
    if (elapsed > US_STATE_DISTRICT_RUN_TIME_LIMIT_MS) {
      return withoutBlock(
        runsState({ status: 'error', error: RERUN_TIME_LIMIT_MESSAGE, canRetry: true, retry })
      );
    }
    return withoutBlock(
      runsState({
        status: 'computing',
        pendingStates: states.map((state) => state.value),
        // The page's nationwide run takes longest; the states run beside it.
        progress: clockProgress(elapsed, US_SOCIETY_WIDE_DURATION_MS),
      })
    );
  }
  if (nationalOutOfDate || anyOnOtherVersions) {
    return olderVersions();
  }

  const status: StateDistrictRuns['status'] = !canAsk
    ? 'idle'
    : completedCount === totalStates
      ? 'complete'
      : anyUnsettled
        ? 'computing'
        : completedCount > 0
          ? 'partial'
          : 'error';

  return withoutBlock({
    status,
    districts,
    pendingStates,
    failedStates,
    failedStateLabels,
    calculationFailures,
    noDistrictStateLabels,
    error:
      calculationFailures[0]?.error ??
      (noDistrictStateLabels.length > 0 ? NO_DISTRICTS_MESSAGE : undefined),
    completedCount,
    totalStates,
    progress: anyUnsettled ? Math.min(average, 99) : 100,
    canStart: canAsk,
    canRetry: retries.length > 0,
    // The states are asked for when the tab opens: there is nothing to start.
    start: doNothing,
    retry: () => retries.forEach((retry) => retry()),
  });
}
