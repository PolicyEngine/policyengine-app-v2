import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { V2PackageVersions } from '@/api/v2ReportRuns';
import { fetchV2WindowYear } from '@/api/v2Reports';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2PageRerun, type ReportRerunState } from '@/hooks/useV2PageRerun';
import { useIsAdminUser, useV2ReportRuns } from '@/hooks/useV2ReportRuns';
import { v2ReportQueryKeys, type V2PageReport } from '@/hooks/useV2Reports';
import { sessionPageReruns, type SessionPageRerun } from '@/libs/flagship/reportPageSession';
import { rerunOffer, type RerunOffer } from '@/libs/flagship/reportRunVersions';

export interface UseV2ReportPageRerunInput {
  countryId: string;
  /** The page's report: an economy report, or a budget window's. */
  reportId: string;
  /** That report as the page read it, once read. */
  report: V2PageReport | undefined;
  /** The run the page reads its report by; none before its first read answered. */
  shownRunId: string | undefined;
  /**
   * The years a budget window's page reads, which are read at a re-run's
   * new run before the page switches to it, so they show at once.
   */
  readYears: readonly string[];
  /** Switches the page's reads to the runs given, by report ID. */
  setShownRuns: Dispatch<SetStateAction<Record<string, string>>>;
}

export interface V2ReportPageRerun {
  /** The page's report's runs, for its run history and the newer-result offer. */
  runList: ReturnType<typeof useV2ReportRuns>;
  /** What the page offers about the run it shows. */
  offer: RerunOffer;
  /**
   * The page's re-run, for its notice and ReportRerunContext. Its state is
   * failed, too, when the reader's newest run failed and the page shows
   * their newest succeeded run in its place.
   */
  reportRerun: ReportRerun;
  /**
   * The reader's newest run hasn't succeeded, and the page is still
   * choosing which run to show: an earlier one that succeeded, if any.
   */
  choosingRun: boolean;
}

const FAILED_RUN_MESSAGE = 'The calculation failed.';
/** Under a budget window's re-run, between its success and the switch. */
const READING_NEW_RESULTS = 'Loading the new results';

/**
 * Everything an API v2 report page needs to run its report again: the
 * report's run list, what it offers about the run it shows (a re-run when
 * that run is out of date, a newer result someone else calculated, or,
 * for an admin, a forced recalculation), and the re-run, of the page's
 * one report (an economy report, or a budget window, whose years are its
 * own), which, once its new run has succeeded, switches the page's reads
 * to it: a budget window's years are read at the new run first.
 * It also pins the page to the run its first read answered, or, when the
 * reader's newest run hasn't succeeded, to the newest earlier run that
 * did (the run list does not say who started each run), following the
 * newest one if it is still calculating.
 */
export function useV2ReportPageRerun({
  countryId,
  reportId,
  report,
  shownRunId,
  readYears,
  setShownRuns,
}: UseV2ReportPageRerunInput): V2ReportPageRerun {
  const queryClient = useQueryClient();
  const reportIds = useMemo(() => [reportId], [reportId]);
  // A budget window's re-run between its success and the switch: its years
  // are being read at the new run, and the re-run still shows as running.
  const [switching, setSwitching] = useState<{
    runs: Record<string, string>;
    versions: V2PackageVersions | undefined;
    force: boolean;
    startedAt?: number;
  } | null>(null);
  // Set while the page writes its own re-run to the session, which its
  // own listener (below) then ignores.
  const writingOwnRerun = useRef(false);
  const keepRerun = useCallback(
    (pageRerun: SessionPageRerun) => {
      writingOwnRerun.current = true;
      try {
        sessionPageReruns.set(reportId, pageRerun);
      } finally {
        writingOwnRerun.current = false;
      }
    },
    [reportId]
  );
  const isWindow = report?.kind === 'budget_window';
  const runList = useV2ReportRuns(countryId, report ? reportId : undefined);
  const isAdmin = useIsAdminUser();
  const pageRerun = useV2PageRerun({
    countryId,
    reportIds,
    currentVersions: report?.current_versions,
    // Kept for the session as soon as API v2 answers, even if the page
    // closed meanwhile: opened again, it follows these runs or shows this.
    onRerunStarted: ({ runs, force, startedAt }) =>
      keepRerun({ kind: 'followed', runs, force, startedAt }),
    onRerunRefused: ({ message, force }) => keepRerun({ kind: 'failed', message, force }),
    onRerunSucceeded: (runs, reports, { force, startedAt }) => {
      const newRunId = runs[reportId];
      const switchRuns = () => {
        setShownRuns((current) => ({ ...current, ...runs }));
        setSwitching(null);
      };
      if (!isWindow || !newRunId) {
        switchRuns();
        return;
      }
      setSwitching({
        runs,
        versions: reports[reportId]?.current_versions,
        force,
        startedAt,
      });
      // A window's years are read at the new run first, as its views read
      // them (useV2WindowYearEconomies), so none shows as calculating.
      void Promise.allSettled(
        readYears.map((year) =>
          queryClient.prefetchQuery({
            queryKey: v2ReportQueryKeys.windowYear(countryId, reportId, newRunId, Number(year)),
            queryFn: () => fetchV2WindowYear(countryId, reportId, Number(year), newRunId),
            staleTime: Infinity,
          })
        )
      ).then(switchRuns);
    },
  });
  // What this session kept of the page's re-run when it was last open, or
  // heard since from a re-run started before the page opened again.
  const kept = useRef(sessionPageReruns.get(reportId));
  // The failure the page shows over its earlier results without a re-run of
  // its own: the reader's newest run's, or one kept from when it was last open.
  const [newestRunFailure, setNewestRunFailure] = useState<{
    message: string;
    force: boolean;
  } | null>(() =>
    kept.current?.kind === 'failed'
      ? { message: kept.current.message, force: kept.current.force }
      : null
  );

  // Once the page's first read answers, the page reads its report by the
  // run that read answered. A later read without a run would answer the
  // reader's newest requested run, which a re-run's request changes to the
  // pending one, and move the page away from the results it shows. When
  // that newest run hasn't succeeded, the page reads the newest run from
  // before it that did, if any (whoever started it: the run list does not
  // say): with the failure above it, or, for a run still calculating,
  // following it as a re-run until it ends.
  const answeredRun = report?.run ?? null;
  const answeredUnfinished = !!answeredRun && answeredRun.status !== 'succeeded';
  const runListSettled = !!runList.data || runList.isError;
  const { follow } = pageRerun;
  useEffect(() => {
    if (shownRunId || !report || !answeredRun) {
      return;
    }
    if (answeredUnfinished) {
      if (!runListSettled) {
        return;
      }
      const runs = runList.data?.items ?? [];
      const answeredIndex = runs.findIndex((run) => run.id === answeredRun.id);
      const earlierRun = runs.slice(answeredIndex + 1).find((run) => run.status === 'succeeded');
      if (earlierRun) {
        setShownRuns((current) => ({ ...current, [reportId]: earlierRun.id }));
        if (answeredRun.status === 'failed') {
          setNewestRunFailure({
            message: answeredRun.error_message || FAILED_RUN_MESSAGE,
            force: false,
          });
        } else {
          follow({ [reportId]: answeredRun.id }, { reports: { [reportId]: report } });
        }
        return;
      }
    }
    // The read by its run starts from this answer, unless it holds a newer one.
    const byRunKey = v2ReportQueryKeys.report(countryId, reportId, answeredRun.id);
    if (!queryClient.getQueryData(byRunKey)) {
      queryClient.setQueryData(byRunKey, report);
    }
    setShownRuns((current) => ({ ...current, [reportId]: answeredRun.id }));
  }, [
    shownRunId,
    report,
    answeredRun,
    answeredUnfinished,
    runListSettled,
    runList.data,
    follow,
    queryClient,
    countryId,
    reportId,
    setShownRuns,
  ]);
  // Until it has chosen, the page shows it is loading, not the unfinished run.
  const choosingRun = !shownRunId && answeredUnfinished;

  // A re-run still calculating when the page was last open is followed
  // again: one kept then, or one answered since, by the page that started it.
  const resumed = useRef(false);
  const [heardRerun, setHeardRerun] = useState(0);
  useEffect(
    () =>
      sessionPageReruns.subscribe(reportId, (pageRerun) => {
        if (writingOwnRerun.current || pageRerun.kind !== 'followed') {
          return;
        }
        kept.current = pageRerun;
        resumed.current = false;
        setNewestRunFailure(null);
        setHeardRerun((count) => count + 1);
      }),
    [reportId]
  );
  useEffect(() => {
    const followed = kept.current?.kind === 'followed' ? kept.current : undefined;
    if (resumed.current || !followed || !report) {
      return;
    }
    resumed.current = true;
    follow(followed.runs, {
      versions: report.current_versions,
      force: followed.force,
      startedAt: followed.startedAt,
    });
  }, [report, follow, heardRerun]);

  const { state: pageRerunState, rerun: pageRerunCall } = pageRerun;
  const switchingNow = !!switching;
  const rerun = useCallback(
    async (options: { force: boolean }) => {
      if (switchingNow) {
        return;
      }
      setNewestRunFailure(null);
      return pageRerunCall(options);
    },
    [pageRerunCall, switchingNow]
  );
  const state = useMemo<ReportRerunState>(
    () =>
      switching
        ? {
            status: 'running',
            force: switching.force,
            versions: switching.versions,
            detail: READING_NEW_RESULTS,
            startedAt: switching.startedAt,
            runs: switching.runs,
          }
        : pageRerunState.status === 'idle' && newestRunFailure
          ? { status: 'failed', ...newestRunFailure }
          : pageRerunState,
    [switching, pageRerunState, newestRunFailure]
  );

  // The re-run as this session keeps it: runs still calculating, or the
  // failure shown; nothing once the page shows the re-run's results.
  useEffect(() => {
    if (state.status === 'running') {
      if (state.runs) {
        keepRerun({
          kind: 'followed',
          runs: state.runs,
          force: state.force,
          startedAt: state.startedAt,
        });
      }
    } else if (state.status === 'failed') {
      keepRerun({ kind: 'failed', message: state.message, force: state.force });
    } else if (kept.current?.kind !== 'followed' || resumed.current) {
      // Kept until a re-run the page was following has been taken up again.
      sessionPageReruns.forget(reportId);
    }
  }, [state, reportId, keepRerun]);
  const reportRerun = useMemo<ReportRerun>(() => ({ state, rerun }), [state, rerun]);
  const offer: RerunOffer = report
    ? rerunOffer({
        shownRun: report.run,
        runs: runList.data?.items,
        currentVersions: report.current_versions,
        isAdmin,
      })
    : { kind: 'none' };
  return { runList, offer, reportRerun, choosingRun };
}
