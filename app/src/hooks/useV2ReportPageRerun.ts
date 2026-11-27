import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2PageRerun } from '@/hooks/useV2PageRerun';
import { useIsAdminUser, useV2ReportRuns } from '@/hooks/useV2ReportRuns';
import { seedRerunReads } from '@/hooks/useV2Reports';
import type { BudgetWindowSpan, V2Comparison } from '@/libs/flagship/comparisonReports';
import { rerunOffer, type RerunOffer } from '@/libs/flagship/reportRunVersions';

export interface UseV2ReportPageRerunInput {
  countryId: string;
  /** The page's own report: its first year's economy report. */
  reportId: string;
  /** That report as the page read it, once read. */
  report: V2EconomyReportItem | undefined;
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
  /** The page's re-run, for its notice and ReportRerunContext. */
  reportRerun: ReportRerun;
}

/**
 * Everything a detailed-save report page needs to run its reports again:
 * its report's run list, what it offers about the run it shows (a re-run
 * when that run is out of date, a newer result someone else calculated,
 * or, for an admin, a forced recalculation), and the re-run of every
 * report it shows, which, once all have succeeded, hands the window's and
 * other years' new reads to their views and switches the page's reads.
 */
export function useV2ReportPageRerun({
  countryId,
  reportId,
  report,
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
  const { state, rerun } = pageRerun;
  const reportRerun = useMemo<ReportRerun>(() => ({ state, rerun }), [state, rerun]);
  const offer: RerunOffer = report
    ? rerunOffer({
        shownRun: report.run,
        runs: runList.data?.items,
        currentVersions: report.current_versions,
        isAdmin,
      })
    : { kind: 'none' };
  return { runList, offer, reportRerun };
}
