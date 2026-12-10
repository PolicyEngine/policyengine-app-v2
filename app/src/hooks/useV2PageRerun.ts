import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { householdRunFailure } from '@/api/v2HouseholdReports';
import {
  RerunNamedRunError,
  rerunV2HouseholdReport,
  rerunV2Report,
  type V2PackageVersions,
} from '@/api/v2ReportRuns';
import {
  budgetWindowResponse,
  economyReportState,
  fetchV2Report,
  NOT_RUN_MESSAGE,
  type V2ReportItem,
} from '@/api/v2Reports';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import { useV2ReportClient, v2ReportQueryKeys } from '@/hooks/useV2Reports';

/** How often a re-run's new runs are read again while they calculate. */
const RERUN_POLL_MS = 3000;
/**
 * How many reads of a new run in a row may fail before the re-run fails
 * with the last one's message: a run whose result can't be read, or an API
 * that stays unavailable, would otherwise leave the progress up for good.
 */
const MAX_FAILED_READS = 3;

/** Where one report's new run stands. */
type RunProgress =
  | { status: 'pending'; windowYears?: { done: number; total: number } }
  | { status: 'succeeded' }
  | { status: 'failed'; message: string };

/**
 * A report read by its new run, as the re-run follows it: a budget
 * window's with its years, a household report's failure with its side's
 * error.
 */
function runProgress(report: V2ReportItem): RunProgress {
  if (report.kind === 'economy') {
    const state = economyReportState(report);
    return state.status === 'complete'
      ? { status: 'succeeded' }
      : state.status === 'error'
        ? { status: 'failed', message: state.message ?? '' }
        : { status: 'pending' };
  }
  if (report.kind === 'budget_window') {
    const response = budgetWindowResponse(report);
    if (response.status === 'ok') {
      return { status: 'succeeded' };
    }
    if (response.status === 'error') {
      return { status: 'failed', message: response.message ?? '' };
    }
    return {
      status: 'pending',
      windowYears: {
        done: response.completed_years?.length ?? 0,
        total: report.budget_window_size || report.run?.years.length || 0,
      },
    };
  }
  switch (report.status) {
    case 'succeeded':
      return { status: 'succeeded' };
    case 'failed':
      return { status: 'failed', message: householdRunFailure(report).message };
    case 'not_run':
      // Read by its run, a report always has one: nothing would end the wait.
      return { status: 'failed', message: NOT_RUN_MESSAGE };
    default:
      return { status: 'pending' };
  }
}

/** "1 of 3 calculations complete · Budget window: 4 of 10 years complete". */
function progressDetail(progress: readonly RunProgress[]): string | undefined {
  const parts: string[] = [];
  if (progress.length > 1) {
    const done = progress.filter((run) => run.status === 'succeeded').length;
    parts.push(`${done} of ${progress.length} calculations complete`);
  }
  for (const run of progress) {
    if (run.status === 'pending' && run.windowYears) {
      parts.push(
        `Budget window: ${run.windowYears.done} of ${run.windowYears.total} years complete`
      );
    }
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** Where the page's re-run stands. */
export type ReportRerunState =
  /** None asked for, or the last one finished and its results show. */
  | { status: 'idle' }
  /** Its runs calculate; the earlier results stay on the page meanwhile. */
  | {
      status: 'running';
      force: boolean;
      /** The versions it calculates on; unknown until API v2 answers, if the page never read them. */
      versions?: V2PackageVersions;
      /** One line under the bar, for example how many of a budget window's years are done. */
      detail?: string;
      /** When its run started (epoch ms). */
      startedAt?: number;
      /** Each report's new run, by report ID, once API v2 has answered which. */
      runs?: Record<string, string>;
      /** The page started it by itself, as its owner opened the report out of date. */
      automatic?: boolean;
    }
  /** One of its runs failed, or could not start; the earlier results stay. */
  | { status: 'failed'; force: boolean; message: string };

/** What the page knows of runs it follows that a re-run of its own did not start. */
export interface FollowOptions {
  /** Each report as read by its run, by report ID, which seeds its read. */
  reports?: Record<string, V2ReportItem>;
  /** The versions the runs calculate on. */
  versions?: V2PackageVersions;
  force?: boolean;
  /** When the runs started (epoch ms); else from the reports' runs. */
  startedAt?: number;
  /** The page started the re-run by itself (ReportRerunState's `automatic`). */
  automatic?: boolean;
}

/** When a run started, for the progress clock: a joined run's own start, not the request's. */
function runStart(run: { started_at: string | null; created_at: string } | null): number {
  const started = Date.parse(run?.started_at ?? run?.created_at ?? '');
  return Number.isFinite(started) ? started : Date.now();
}

interface PendingRerun {
  force: boolean;
  /** Each report's new run, by report ID. */
  runs: Record<string, string>;
  /** The versions they calculate on; unknown when no answer gave them and the page read none. */
  versions: V2PackageVersions | undefined;
  startedAt: number;
  automatic: boolean;
}

/**
 * A household report linked to the page's economy report (a household on
 * its Household tab), which the report's re-run runs again with it.
 */
export interface LinkedHouseholdReport {
  reportId: string;
  /** The variables its new run calculates (none listed: every variable). */
  variables: readonly string[];
}

export interface UseV2PageRerunInput {
  countryId: string;
  /**
   * The API v2 reports the page shows, which it runs again together: an
   * economy report, a budget window (whose years are its own), or a
   * household report, and with an economy report the household reports
   * linked to it.
   */
  reportIds: readonly string[];
  /**
   * The household reports among `reportIds`, by report ID, each with the
   * variables its page reads, which its new run calculates (none listed:
   * every variable). The other reports are economy reports or budget windows.
   */
  householdVariables?: Readonly<Record<string, readonly string[]>>;
  /**
   * Reads the household reports linked to the page's report, as each
   * re-run starts, so each is run again with it, in the same re-run: one
   * that fails fails the re-run, as any of its runs does. A read that
   * fails fails the re-run with its message, and runs nothing.
   */
  linkedHouseholds?: () => Promise<readonly LinkedHouseholdReport[]>;
  /**
   * The versions API v2 runs now, as the page's report says, until a
   * re-run answers them; unknown before the report is read.
   */
  currentVersions: V2PackageVersions | undefined;
  /**
   * Told, once every new run has succeeded, each report's new run and the
   * report read by it, both by report ID, and how the re-run was run.
   */
  onRerunSucceeded: (
    runs: Record<string, string>,
    reports: Record<string, V2ReportItem>,
    rerun: { force: boolean; startedAt: number; automatic: boolean }
  ) => void;
  /**
   * Told when API v2 has answered a re-run's requests with their runs, and
   * when a request is refused: so the page can keep them for the session,
   * even when it closed while the requests were answered.
   */
  onRerunStarted?: (started: {
    runs: Record<string, string>;
    force: boolean;
    startedAt: number;
    automatic: boolean;
  }) => void;
  onRerunRefused?: (refused: { force: boolean; message: string }) => void;
  pollIntervalMs?: number;
}

/**
 * The re-run behind a report page's action. It posts a re-run of every
 * report the page shows, and of the household reports linked to it
 * (`linkedHouseholds`), as the reader, so API v2 records each run as
 * theirs; each request ends on a new run, or joins the one already on the
 * current versions. It follows those runs, and once every one has
 * succeeded tells the page each report's new run, so the page switches
 * all its results at once. Until then the page keeps showing its earlier
 * runs. When a request is refused or a run fails, the re-run fails with
 * that message, the page keeps its runs, and `rerun` tries again. A
 * refused request also rejects `rerun`'s promise, with the same error.
 */
export function useV2PageRerun({
  countryId,
  reportIds,
  householdVariables,
  linkedHouseholds,
  currentVersions,
  onRerunSucceeded,
  onRerunStarted,
  onRerunRefused,
  pollIntervalMs = RERUN_POLL_MS,
}: UseV2PageRerunInput): {
  state: ReportRerunState;
  /** Runs the reports again; `automatic` when the page does so by itself. */
  rerun: (options: { force: boolean; automatic?: boolean }) => Promise<void>;
  /**
   * Follows runs already under way, by report ID, as a re-run's, with each
   * report read by its run, when known: a re-run this session started
   * before the page opened again.
   */
  follow: (runs: Record<string, string>, options: FollowOptions) => void;
} {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const [starting, setStarting] = useState<{ force: boolean; automatic: boolean } | null>(null);
  const [pending, setPending] = useState<PendingRerun | null>(null);
  const [failure, setFailure] = useState<{ force: boolean; message: string } | null>(null);
  const succeeded = useRef(onRerunSucceeded);
  succeeded.current = onRerunSucceeded;
  const started = useRef(onRerunStarted);
  started.current = onRerunStarted;
  const refused = useRef(onRerunRefused);
  refused.current = onRerunRefused;
  const readLinkedHouseholds = useRef(linkedHouseholds);
  readLinkedHouseholds.current = linkedHouseholds;
  // One re-run at a time: a second call while one starts or calculates
  // would post again, and its outcome could outrank the first's.
  const inFlight = useRef(false);
  // The run history lists the new runs as soon as they exist, and again
  // once they end, whether they succeeded or failed.
  const refreshRunLists = useCallback(
    (rerunReportIds: readonly string[]) => {
      for (const reportId of rerunReportIds) {
        void queryClient.invalidateQueries({ queryKey: v2ReportRunsQueryKey(countryId, reportId) });
      }
    },
    [queryClient, countryId]
  );

  const rerun = useCallback(
    async ({ force, automatic = false }: { force: boolean; automatic?: boolean }) => {
      if (reportIds.length === 0 || inFlight.current) {
        return;
      }
      inFlight.current = true;
      setFailure(null);
      setPending(null);
      setStarting({ force, automatic });
      // The reports this re-run runs: the page's, and the household reports
      // linked to it, once read.
      let rerunReportIds = reportIds;
      try {
        const linked = (await readLinkedHouseholds.current?.()) ?? [];
        const linkedVariables = Object.fromEntries(
          linked
            .filter((household) => !reportIds.includes(household.reportId))
            .map((household) => [household.reportId, household.variables])
        );
        rerunReportIds = [...reportIds, ...Object.keys(linkedVariables)];
        const variablesById = { ...householdVariables, ...linkedVariables };
        const settled = await Promise.allSettled(
          rerunReportIds.map((reportId): Promise<V2ReportItem> => {
            const variables = variablesById[reportId];
            return variables
              ? rerunV2HouseholdReport(countryId, reportId, { force, variables }, client)
              : rerunV2Report(countryId, reportId, { force }, client);
          })
        );
        // A refusal that names no run fails the re-run; one that names a
        // run (under way, or started but not answered) is followed.
        const refusal = settled.find(
          (outcome): outcome is PromiseRejectedResult =>
            outcome.status === 'rejected' && !(outcome.reason instanceof RerunNamedRunError)
        );
        if (refusal) {
          throw refusal.reason;
        }
        const runs: Record<string, string> = {};
        let firstAnswer: V2ReportItem | undefined;
        settled.forEach((outcome, index) => {
          const reportId = rerunReportIds[index];
          if (outcome.status === 'rejected') {
            runs[reportId] = (outcome.reason as RerunNamedRunError).runId;
            return;
          }
          const answer = outcome.value;
          if (!answer.run) {
            throw new Error('API v2 answered the re-run without naming its run.');
          }
          runs[reportId] = answer.run.id;
          firstAnswer = firstAnswer ?? answer;
          // The answer is the report read by its new run, under the key the
          // page reads it by once it switches: no need to read it again.
          queryClient.setQueryData(
            v2ReportQueryKeys.report(countryId, reportId, answer.run.id),
            answer
          );
        });
        const startedAt = firstAnswer ? runStart(firstAnswer.run) : Date.now();
        setPending({
          force,
          runs,
          versions: firstAnswer?.current_versions ?? currentVersions,
          startedAt,
          automatic,
        });
        started.current?.({ runs, force, startedAt, automatic });
        refreshRunLists(rerunReportIds);
      } catch (error) {
        inFlight.current = false;
        // Some requests may have started runs before one was refused.
        refreshRunLists(rerunReportIds);
        const message = error instanceof Error ? error.message : 'The re-run could not start.';
        setFailure({ force, message });
        refused.current?.({ force, message });
        throw error;
      } finally {
        setStarting(null);
      }
    },
    [
      reportIds,
      householdVariables,
      countryId,
      client,
      queryClient,
      refreshRunLists,
      currentVersions,
    ]
  );

  const follow = useCallback(
    (
      runs: Record<string, string>,
      { reports = {}, versions, force = false, startedAt, automatic = false }: FollowOptions
    ) => {
      const [firstReport] = Object.values(reports);
      // Unknown versions (a saved report's first run, followed before
      // anything was read) show as the current version of the model.
      const followedVersions = versions ?? firstReport?.current_versions;
      if (inFlight.current || Object.keys(runs).length === 0) {
        return;
      }
      inFlight.current = true;
      for (const [reportId, runId] of Object.entries(runs)) {
        const key = v2ReportQueryKeys.report(countryId, reportId, runId);
        if (reports[reportId] && !queryClient.getQueryData(key)) {
          queryClient.setQueryData(key, reports[reportId]);
        }
      }
      setFailure(null);
      setPending({
        force,
        runs,
        versions: followedVersions,
        startedAt: startedAt ?? (firstReport ? runStart(firstReport.run) : Date.now()),
        automatic,
      });
    },
    [countryId, queryClient]
  );

  const pendingRuns = pending ? Object.entries(pending.runs) : [];
  const reads = useQueries({
    queries: pendingRuns.map(([reportId, runId]) => ({
      queryKey: v2ReportQueryKeys.report(countryId, reportId, runId),
      queryFn: () => fetchV2Report(countryId, reportId, { runId, client }),
      staleTime: Infinity,
      // A read that fails is tried again at the polling interval; one that
      // keeps failing fails the re-run (below).
      retry: MAX_FAILED_READS - 1,
      retryDelay: pollIntervalMs,
      refetchInterval: (query: { state: { data?: V2ReportItem } }) =>
        query.state.data && runProgress(query.state.data).status === 'pending'
          ? pollIntervalMs
          : false,
    })),
  });
  const progress: RunProgress[] = reads.map((read) =>
    read.isError
      ? { status: 'failed', message: read.error.message }
      : read.data
        ? runProgress(read.data)
        : { status: 'pending' }
  );
  const failedRun = progress.find(
    (run): run is Extract<RunProgress, { status: 'failed' }> => run.status === 'failed'
  );
  const allSucceeded = progress.length > 0 && progress.every((run) => run.status === 'succeeded');

  useEffect(() => {
    if (!pending) {
      return;
    }
    if (failedRun) {
      inFlight.current = false;
      setFailure({ force: pending.force, message: failedRun.message });
      setPending(null);
      refreshRunLists(Object.keys(pending.runs));
    } else if (allSucceeded) {
      const reports: Record<string, V2ReportItem> = {};
      pendingRuns.forEach(([reportId], index) => {
        const report = reads[index].data;
        if (report) {
          reports[reportId] = report;
        }
      });
      inFlight.current = false;
      setPending(null);
      refreshRunLists(Object.keys(pending.runs));
      succeeded.current(pending.runs, reports, {
        force: pending.force,
        startedAt: pending.startedAt,
        automatic: pending.automatic,
      });
    }
    // The reads it hands on are this render's: the effect runs when
    // allSucceeded turns true, and only once, since it clears pending.
  }, [pending, failedRun, allSucceeded, refreshRunLists]);

  const detail = pending ? progressDetail(progress) : undefined;
  // One object while nothing changes, so the views reading the page's
  // ReportRerunContext re-render only when the re-run moves.
  const state = useMemo<ReportRerunState>(
    () =>
      failure
        ? { status: 'failed', ...failure }
        : pending
          ? {
              status: 'running',
              force: pending.force,
              versions: pending.versions,
              detail,
              startedAt: pending.startedAt,
              runs: pending.runs,
              automatic: pending.automatic,
            }
          : starting
            ? {
                status: 'running',
                force: starting.force,
                versions: currentVersions,
                automatic: starting.automatic,
              }
            : { status: 'idle' },
    [failure, pending, detail, starting, currentVersions]
  );
  return { state, rerun, follow };
}
