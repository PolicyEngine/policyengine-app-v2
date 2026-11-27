import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { createPublicApiClient } from '@/api/publicApi/client';
import { rerunV2Report, type V2PackageVersions } from '@/api/v2ReportRuns';
import {
  budgetWindowResponse,
  economyReportState,
  fetchV2Report,
  type V2ReportItem,
} from '@/api/v2Reports';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import { useV2SessionCredentials } from '@/libs/auth/useV2UserClient';
import type { RunStage } from '@/types/calculation';

/** How often a re-run's new runs are read again while they calculate. */
const RERUN_POLL_MS = 3000;

/** Where one report's new run stands. */
type RunProgress =
  | { status: 'pending'; windowYears?: { done: number; total: number } }
  | { status: 'succeeded' }
  | { status: 'failed'; message: string };

const HOUSEHOLD_MESSAGE = 'API v1 answered a household report for an economy report page.';

/** A report read by its new run, as the re-run follows it: a budget window's with its years. */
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
  return { status: 'failed', message: HOUSEHOLD_MESSAGE };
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
      /** The versions it calculates on; unknown until API v1 answers, if the page never read them. */
      versions?: V2PackageVersions;
      /** One line under the bar, for example how many of a budget window's years are done. */
      detail?: string;
      runStage?: RunStage;
      /** When its run started (epoch ms). */
      startedAt?: number;
    }
  /** One of its runs failed, or could not start; the earlier results stay. */
  | { status: 'failed'; force: boolean; message: string };

interface PendingRerun {
  force: boolean;
  /** Each report's new run, by report ID. */
  runs: Record<string, string>;
  versions: V2PackageVersions;
  startedAt: number;
}

export interface UseV2PageRerunInput {
  countryId: string;
  /**
   * Every detailed-save report the page shows: the first year's economy
   * report, its budget window's report and each other year opened.
   */
  reportIds: readonly string[];
  /**
   * The versions API v1 runs now, as the page's report says, until a
   * re-run answers them; unknown before the report is read.
   */
  currentVersions: V2PackageVersions | undefined;
  /** Told each report's new run, by report ID, once every one has succeeded. */
  onRerunSucceeded: (runs: Record<string, string>) => void;
  pollIntervalMs?: number;
}

/**
 * The re-run behind a report page's action. It posts a re-run of every
 * report the page shows, as the reader, so API v1 records each run as
 * theirs; each request ends on a new run, or joins the one already on the
 * current versions. It follows those runs, and once every one has
 * succeeded tells the page each report's new run, so the page switches
 * all its results at once. Until then the page keeps showing its earlier
 * runs. When a request is refused or a run fails, the re-run fails with
 * that message, the page keeps its runs, and `rerun` tries again.
 */
export function useV2PageRerun({
  countryId,
  reportIds,
  currentVersions,
  onRerunSucceeded,
  pollIntervalMs = RERUN_POLL_MS,
}: UseV2PageRerunInput): {
  state: ReportRerunState;
  rerun: (options: { force: boolean }) => Promise<void>;
} {
  const credentials = useV2SessionCredentials();
  const client = useMemo(() => createPublicApiClient({ credentials }), [credentials]);
  const queryClient = useQueryClient();
  const [starting, setStarting] = useState<{ force: boolean } | null>(null);
  const [pending, setPending] = useState<PendingRerun | null>(null);
  const [failure, setFailure] = useState<{ force: boolean; message: string } | null>(null);
  const succeeded = useRef(onRerunSucceeded);
  succeeded.current = onRerunSucceeded;

  const rerun = useCallback(
    async ({ force }: { force: boolean }) => {
      if (reportIds.length === 0) {
        return;
      }
      setFailure(null);
      setPending(null);
      setStarting({ force });
      try {
        const answers = await Promise.all(
          reportIds.map((reportId) => rerunV2Report(countryId, reportId, { force }, client))
        );
        const runs: Record<string, string> = {};
        answers.forEach((answer, index) => {
          if (!answer.run) {
            throw new Error('API v1 answered the re-run without naming its run.');
          }
          const reportId = reportIds[index];
          runs[reportId] = answer.run.id;
          // The answer is the report read by its new run, under the key the
          // page reads it by once it switches: no need to read it again.
          queryClient.setQueryData(
            v2ReportQueryKeys.report(countryId, reportId, answer.run.id),
            answer
          );
        });
        setPending({ force, runs, versions: answers[0].current_versions, startedAt: Date.now() });
      } catch (error) {
        setFailure({
          force,
          message: error instanceof Error ? error.message : 'The re-run could not start.',
        });
      } finally {
        setStarting(null);
      }
    },
    [reportIds, countryId, client, queryClient]
  );

  const pendingRuns = pending ? Object.entries(pending.runs) : [];
  const reads = useQueries({
    queries: pendingRuns.map(([reportId, runId]) => ({
      queryKey: v2ReportQueryKeys.report(countryId, reportId, runId),
      queryFn: () => fetchV2Report(countryId, reportId, { runId, client }),
      staleTime: Infinity,
      refetchInterval: (query: { state: { data?: V2ReportItem } }) =>
        query.state.data && runProgress(query.state.data).status === 'pending'
          ? pollIntervalMs
          : false,
    })),
  });
  const progress: RunProgress[] = reads.map((read) =>
    read.data ? runProgress(read.data) : { status: 'pending' }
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
      setFailure({ force: pending.force, message: failedRun.message });
      setPending(null);
    } else if (allSucceeded) {
      setPending(null);
      for (const reportId of Object.keys(pending.runs)) {
        void queryClient.invalidateQueries({ queryKey: v2ReportRunsQueryKey(countryId, reportId) });
      }
      succeeded.current(pending.runs);
    }
  }, [pending, failedRun, allSucceeded, queryClient, countryId]);

  const state: ReportRerunState = failure
    ? { status: 'failed', ...failure }
    : pending
      ? {
          status: 'running',
          force: pending.force,
          versions: pending.versions,
          detail: progressDetail(progress),
          startedAt: pending.startedAt,
        }
      : starting
        ? { status: 'running', force: starting.force, versions: currentVersions }
        : { status: 'idle' };
  return { state, rerun };
}
