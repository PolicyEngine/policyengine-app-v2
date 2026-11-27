import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2PageRerun } from '@/hooks/useV2PageRerun';
import { useIsAdminUser, useV2ReportRuns } from '@/hooks/useV2ReportRuns';
import { seedRerunReads, v2ReportQueryKeys } from '@/hooks/useV2Reports';
import type { BudgetWindowSpan, V2Comparison } from '@/libs/flagship/comparisonReports';
import { rerunOffer, type RerunOffer } from '@/libs/flagship/reportRunVersions';

export interface UseV2ReportPageRerunInput {
  countryId: string;
  /** The page's own report: its first year's economy report. */
  reportId: string;
  /** That report as the page read it, once read. */
  report: V2EconomyReportItem | undefined;
  /** The run the page reads its report by; none before its first read answered. */
  shownRunId: string | undefined;
  /** The page's other reports, as known: its budget window's and each other year's. */
  otherReportIds: readonly string[];
  /** What the page's reports compare, once its report is read. */
  comparison: V2Comparison | null;
  budgetWindow: BudgetWindowSpan | undefined;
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

/**
 * Everything a detailed-save report page needs to run its reports again:
 * its report's run list, what it offers about the run it shows (a re-run
 * when that run is out of date, a newer result someone else calculated,
 * or, for an admin, a forced recalculation), and the re-run of every
 * report it shows, which, once all have succeeded, hands the window's and
 * other years' new reads to their views and switches the page's reads.
 * It also pins the page to the run its first read answered, or, when the
 * reader's newest run hasn't succeeded, to their newest earlier run that
 * did, following the newest one if it is still calculating.
 */
export function useV2ReportPageRerun({
  countryId,
  reportId,
  report,
  shownRunId,
  otherReportIds,
  comparison,
  budgetWindow,
  setShownRuns,
}: UseV2ReportPageRerunInput): V2ReportPageRerun {
  const queryClient = useQueryClient();
  const reportIdsKey = JSON.stringify([reportId, ...otherReportIds]);
  const reportIds = useMemo(() => JSON.parse(reportIdsKey) as string[], [reportIdsKey]);
  const runList = useV2ReportRuns(countryId, report ? reportId : undefined);
  const isAdmin = useIsAdminUser();
  const pageRerun = useV2PageRerun({
    countryId,
    reportIds,
    currentVersions: report?.current_versions,
    onRerunSucceeded: (runs, reports) => {
      if (comparison) {
        seedRerunReads(queryClient, { comparison, span: budgetWindow, runs, reports });
      }
      setShownRuns((current) => ({ ...current, ...runs }));
    },
  });
  // The message of the reader's newest run, when it failed and the page
  // shows their newest succeeded run in its place.
  const [newestRunFailure, setNewestRunFailure] = useState<string | null>(null);

  // Once the page's first read answers, the page reads its report by the
  // run that read answered. A later read without a run would answer the
  // reader's newest requested run, which a re-run's request changes to the
  // pending one, and move the page away from the results it shows. When
  // that newest run hasn't succeeded, the page reads the reader's newest
  // run from before it that did, if any: with the failure above it, or,
  // for a run still calculating, following it as a re-run until it ends.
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
          setNewestRunFailure(answeredRun.error_message || FAILED_RUN_MESSAGE);
        } else {
          follow({ [reportId]: answeredRun.id }, { [reportId]: report });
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

  const { state: pageRerunState, rerun: pageRerunCall } = pageRerun;
  const rerun = useCallback(
    (options: { force: boolean }) => {
      setNewestRunFailure(null);
      return pageRerunCall(options);
    },
    [pageRerunCall]
  );
  const state = useMemo(
    () =>
      pageRerunState.status === 'idle' && newestRunFailure
        ? { status: 'failed' as const, force: false, message: newestRunFailure }
        : pageRerunState,
    [pageRerunState, newestRunFailure]
  );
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
