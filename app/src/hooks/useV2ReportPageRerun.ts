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
   * The reader's newest run failed and the page is still finding whether
   * an earlier one succeeded; it shows that instead of the failure.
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
 * reader's newest run failed, to their newest succeeded run.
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
  // that newest run failed, the page reads the reader's newest succeeded
  // run instead, with the failure above it.
  const answeredRun = report?.run ?? null;
  const answeredFailed = answeredRun?.status === 'failed';
  const runListSettled = !!runList.data || runList.isError;
  useEffect(() => {
    if (shownRunId || !report || !answeredRun) {
      return;
    }
    if (answeredFailed) {
      if (!runListSettled) {
        return;
      }
      const succeededRun = runList.data?.items.find((run) => run.status === 'succeeded');
      if (succeededRun) {
        setNewestRunFailure(answeredRun.error_message || FAILED_RUN_MESSAGE);
        setShownRuns((current) => ({ ...current, [reportId]: succeededRun.id }));
        return;
      }
    }
    queryClient.setQueryData(v2ReportQueryKeys.report(countryId, reportId, answeredRun.id), report);
    setShownRuns((current) => ({ ...current, [reportId]: answeredRun.id }));
  }, [
    shownRunId,
    report,
    answeredRun,
    answeredFailed,
    runListSettled,
    runList.data,
    queryClient,
    countryId,
    reportId,
    setShownRuns,
  ]);
  const choosingRun = !shownRunId && answeredFailed && !runListSettled;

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
