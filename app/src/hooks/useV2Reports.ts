import { useMemo } from 'react';
import { useQueries, useQuery, type QueryClient } from '@tanstack/react-query';
import type { BudgetWindowParams } from '@/api/budgetWindow';
import { createPublicApiClient, type PublicApiClient } from '@/api/publicApi/client';
import {
  budgetWindowResponse,
  economyReportState,
  fetchV2Report,
  fetchV2ReportSummary,
  isV2ReportRunning,
  submitV2BudgetWindowReport,
  submitV2EconomyReport,
  V2_CURRENT_LAW_POLICY_ID,
  type V2EconomyReportItem,
  type V2EconomyReportState,
  type V2ReportItem,
} from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { useShownReportRuns } from '@/contexts/ShownReportRunsContext';
import type { PolledBudgetWindow } from '@/hooks/useBudgetWindow';
import type { ReportYearEconomy } from '@/hooks/useReportYearEconomy';
import { useV2SessionCredentials } from '@/libs/auth/useV2UserClient';
import {
  comparisonReports,
  type BudgetWindowSpan,
  type V2Comparison,
} from '@/libs/flagship/comparisonReports';

/** How often a running economy report is read again. */
const ECONOMY_POLL_MS = 3000;
/** How often a running budget window is read again, as on v1. */
const BUDGET_WINDOW_POLL_MS = 5000;

/**
 * The comparison a report's views name by its two policies (current law
 * as V2_CURRENT_LAW_POLICY_ID) and its region's catalog code.
 */
export function v2Comparison(
  countryId: string,
  reformPolicyId: string,
  baselinePolicyId: string | null | undefined,
  regionCode: string
): V2Comparison {
  return {
    countryId,
    regionCode,
    reformPolicyId,
    baselinePolicyId:
      baselinePolicyId && baselinePolicyId !== V2_CURRENT_LAW_POLICY_ID ? baselinePolicyId : null,
  };
}

const comparisonKeyParts = (comparison: V2Comparison) =>
  [
    comparison.countryId,
    comparison.regionCode,
    comparison.baselinePolicyId,
    comparison.reformPolicyId,
  ] as const;

/** A read by a named run is its own query; a read by API v2's default run keeps its key. */
const byRun = (runId: string | undefined) => (runId ? [runId] : []);

export const v2ReportQueryKeys = {
  report: (countryId: string, reportId: string, runId?: string) =>
    ['v2-report', countryId, reportId, ...byRun(runId)] as const,
  budgetWindow: (comparison: V2Comparison, span: BudgetWindowSpan, runId?: string) =>
    [
      'v2-budget-window',
      ...comparisonKeyParts(comparison),
      span.startYear,
      span.windowSize,
      ...byRun(runId),
    ] as const,
  year: (comparison: V2Comparison, year: number, runId?: string) =>
    ['v2-report-year', ...comparisonKeyParts(comparison), year, ...byRun(runId)] as const,
  /** A report's summary, as the list route answers it (useV2ReportSummary). */
  summary: (countryId: string, reportId: string) =>
    ['v2-report-summary', countryId, reportId] as const,
};

/**
 * The API v2 client for `/v2/reports` reads, sent as the session's
 * user. API v2 answers a read without a run ID with the requesting user's
 * newest recorded run, so a reader keeps seeing their own run rather than
 * a newer one someone else started; a read that names nobody would get the
 * newest succeeded run instead.
 */
export function useV2ReportClient(): PublicApiClient {
  const credentials = useV2SessionCredentials();
  return useMemo(() => createPublicApiClient({ credentials }), [credentials]);
}

const isMissing = (error: unknown) => isV2ApiError(error, 404);
/**
 * Retries for a submission or read: none when the API refused the request
 * (a 4xx answer, such as a region the catalog lacks), which asking again
 * would only submit again.
 */
const retryUnlessRefused = (allowed: number) => (failureCount: number, error: Error) =>
  !(isV2ApiError(error) && error.status >= 400 && error.status < 500) && failureCount < allowed;
/** A few retries for a failed read; none for a report that is not there. */
const retryUnlessMissing = (failureCount: number, error: unknown) =>
  !isMissing(error) && failureCount < 3;

const pollWhileRunning =
  (intervalMs: number) =>
  (query: { state: { data?: Pick<V2ReportItem, 'status'> } }): number | false =>
    query.state.data && isV2ReportRunning(query.state.data) ? intervalMs : false;

export interface V2EconomyReportData {
  /** The economy report, once read. */
  report: V2EconomyReportItem | undefined;
  /** Where it stands, as the page shows it. */
  state: V2EconomyReportState | undefined;
  isLoading: boolean;
  /** Why it could not be read, while nothing has been. */
  error: Error | null;
  /** No economy report has this ID in the country (or the ID is a budget window's). */
  notFound: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * A v2 economy report by its ID, read again while its run calculates.
 * Reading starts no run: a report with none (one migrated from v1) reads
 * as not calculated yet.
 */
export function useV2EconomyReport(
  countryId: string,
  reportId: string | undefined,
  {
    pollIntervalMs = ECONOMY_POLL_MS,
    runId,
  }: {
    pollIntervalMs?: number;
    /** The run to read, once the reader has run the report again; else API v2's default. */
    runId?: string;
  } = {}
): V2EconomyReportData {
  const client = useV2ReportClient();
  const query = useQuery({
    queryKey: v2ReportQueryKeys.report(countryId, reportId ?? '', runId),
    queryFn: () => fetchV2Report(countryId, reportId!, { runId, client }),
    enabled: !!reportId,
    refetchInterval: pollWhileRunning(pollIntervalMs),
    retry: retryUnlessMissing,
    staleTime: 30_000,
  });
  const read = query.data;
  const report = read?.kind === 'economy' ? read : undefined;
  // A failed refetch keeps what was read: only a report with nothing read counts as failed.
  const unloadedError = read ? null : (query.error as Error | null);
  return {
    report,
    state: report ? economyReportState(report) : undefined,
    isLoading: query.isLoading,
    error: unloadedError,
    notFound: (!!unloadedError && isMissing(unloadedError)) || (!!read && !report),
    refetch: () => query.refetch(),
  };
}

/**
 * A v2 report's budget window: the budget-window report of the same
 * comparison over the window's years, in the response shape the
 * budget-window views read. This session's report of the comparison and
 * window is read when it knows one (submitted with the run), else the
 * one a browser record kept (`keptReportId`); otherwise one is
 * submitted, once for every view on the page, and kept for the session.
 * Read again while its years calculate.
 */
export function useV2BudgetWindow(
  countryId: string,
  reformPolicyId: string | undefined,
  baselinePolicyId: string | undefined,
  params: BudgetWindowParams,
  {
    enabled,
    keptReportId,
    shownRuns: pageRuns,
  }: {
    enabled: boolean;
    keptReportId?: string | null;
    /**
     * The runs the page shows, by report ID. The report page passes its
     * own, since it calls this above the context it provides; the
     * budget-window views read them from ShownReportRunsContext.
     */
    shownRuns?: Readonly<Record<string, string>>;
  }
) {
  const comparison = v2Comparison(countryId, reformPolicyId ?? '', baselinePolicyId, params.region);
  const span = { startYear: params.startYear, windowSize: params.windowSize };
  // The run the page shows for the window's report, once the reader has run it again.
  const contextRuns = useShownReportRuns();
  const shownRuns = pageRuns ?? contextRuns;
  const client = useV2ReportClient();
  const knownReportId = comparisonReports.budgetWindow(comparison, span, keptReportId);
  const runId = knownReportId ? shownRuns[knownReportId] : undefined;
  const query = useQuery({
    queryKey: v2ReportQueryKeys.budgetWindow(comparison, span, runId),
    // The v1 window's answer shape, so either serves the same views; a v2
    // window never counts failed checks (see retry).
    queryFn: async (): Promise<PolledBudgetWindow> => {
      const known = comparisonReports.budgetWindow(comparison, span, keptReportId);
      const report = known
        ? await fetchV2Report(countryId, known, { runId: shownRuns[known], client })
        : await submitV2BudgetWindowReport({ ...comparison, ...span });
      if (report.kind !== 'budget_window') {
        throw new Error('The budget window’s report is not a budget-window report.');
      }
      comparisonReports.rememberBudgetWindow(comparison, span, report.id);
      return budgetWindowResponse(report);
    },
    enabled: enabled && !!reformPolicyId && !!baselinePolicyId,
    refetchInterval: (windowQuery) =>
      windowQuery.state.data?.status === 'computing' ? BUDGET_WINDOW_POLL_MS : false,
    staleTime: Infinity,
    // Only a read is tried again: a failed submission may have reached the
    // API, and a second one would make a second report.
    retry: (failureCount, error) =>
      !!comparisonReports.budgetWindow(comparison, span, keptReportId) &&
      retryUnlessRefused(2)(failureCount, error),
  });
  return {
    ...query,
    // Trying a failed window again submits a new one; a window that could
    // not be read is read again.
    refetch: (options?: Parameters<typeof query.refetch>[0]) => {
      if (query.data?.status === 'error') {
        comparisonReports.forgetBudgetWindow(comparison, span);
      }
      return query.refetch(options);
    },
  };
}

/** A year of an API v2 report's budget window: its results, and the economy report they come from. */
export interface V2ReportYearEconomy extends ReportYearEconomy {
  /** The year's economy report, once read; the Local areas tab finds its local-area report from it. */
  report?: V2EconomyReportItem;
}

/**
 * Other years of a v2 report's budget window, in full: for each year
 * asked for, an economy report of the same comparison for that year,
 * read again while it runs. This session's report of a year is read when
 * it knows one, else the one the page kept for it (`keptYearReports`);
 * otherwise one is submitted and kept for the session. Years not asked
 * for do not run. Trying a failed year again submits a new report of it;
 * a year that could not be read is read again.
 */
export function useV2ReportYearEconomies({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  region,
  years,
  keptYearReports = {},
  shownRuns: pageRuns,
}: {
  countryId: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  /** The report's region, by catalog code. */
  region?: string;
  years: string[];
  /** The report each year became, as the page kept it, by year; '' or absent for none. */
  keptYearReports?: Record<string, string>;
  /** The runs the page shows, by report ID, as useV2BudgetWindow takes them. */
  shownRuns?: Readonly<Record<string, string>>;
}): Record<string, V2ReportYearEconomy> {
  const comparison = v2Comparison(countryId, reformPolicyId ?? '', baselinePolicyId, region ?? '');
  const ready = !!reformPolicyId && !!baselinePolicyId && !!region;
  // The run the page shows for each year's report, once the reader has run it again.
  const contextRuns = useShownReportRuns();
  const shownRuns = pageRuns ?? contextRuns;
  const client = useV2ReportClient();
  const yearRunId = (year: string) => {
    const known = comparisonReports.year(comparison, Number(year), keptYearReports[year]);
    return known ? shownRuns[known] : undefined;
  };
  const results = useQueries({
    queries: years.map((year) => ({
      queryKey: v2ReportQueryKeys.year(comparison, Number(year), yearRunId(year)),
      queryFn: async (): Promise<V2EconomyReportItem> => {
        const known = comparisonReports.year(comparison, Number(year), keptYearReports[year]);
        const report = known
          ? await fetchV2Report(countryId, known, { runId: shownRuns[known], client })
          : await submitV2EconomyReport({ ...comparison, year: Number(year) });
        if (report.kind !== 'economy') {
          throw new Error('The year’s report is not an economy report.');
        }
        comparisonReports.rememberYear(comparison, Number(year), report.id);
        return report;
      },
      enabled: ready,
      refetchInterval: pollWhileRunning(ECONOMY_POLL_MS),
      staleTime: Infinity,
      // Only a read is tried again, as for a budget window.
      retry: (failureCount: number, error: Error) =>
        !!comparisonReports.year(comparison, Number(year), keptYearReports[year]) &&
        retryUnlessRefused(1)(failureCount, error),
    })),
  });
  return Object.fromEntries(
    years.map((year, index) => {
      const query = results[index];
      const state = query.data ? economyReportState(query.data) : undefined;
      const status: ReportYearEconomy['status'] = !ready
        ? 'idle'
        : query.isError && !state
          ? 'error'
          : (state?.status ?? 'pending');
      return [
        year,
        {
          output: state?.output ?? null,
          status,
          message:
            status === 'error'
              ? (state?.message ?? (query.error as Error | null)?.message)
              : undefined,
          runStage: state?.runStage,
          report: query.data,
          retry: () => {
            if (state?.status === 'error') {
              comparisonReports.forgetYear(comparison, Number(year));
            }
            void query.refetch();
          },
        },
      ];
    })
  );
}

/**
 * After a page's re-run, each report read by its new run, under the keys
 * the page's budget-window views and other years read it by: they switch
 * with the page rather than read their reports again. The page's own
 * report is read by its key already (useV2PageRerun follows it there).
 */
export function seedRerunReads(
  queryClient: QueryClient,
  {
    comparison,
    span,
    runs,
    reports,
  }: {
    comparison: V2Comparison;
    span: BudgetWindowSpan | undefined;
    /** Each report's new run, by report ID. */
    runs: Readonly<Record<string, string>>;
    /** Each report read by its new run, by report ID. */
    reports: Readonly<Record<string, V2ReportItem>>;
  }
): void {
  for (const [reportId, runId] of Object.entries(runs)) {
    const report = reports[reportId];
    if (report?.kind === 'budget_window' && span) {
      queryClient.setQueryData(
        v2ReportQueryKeys.budgetWindow(comparison, span, runId),
        budgetWindowResponse(report)
      );
    } else if (report?.kind === 'economy' && report.year) {
      queryClient.setQueryData(v2ReportQueryKeys.year(comparison, report.year, runId), report);
    }
  }
}

/**
 * A v2 report's summary (its status, year, simulations and newest run,
 * without its result), as the lists of saved reports show it. Listing
 * never starts a report's first run. Nothing is read without an ID.
 */
export function useV2ReportSummary(countryId: string, reportId: string | null | undefined) {
  return useQuery({
    queryKey: v2ReportQueryKeys.summary(countryId, reportId ?? ''),
    queryFn: () => fetchV2ReportSummary(countryId, reportId!),
    enabled: !!reportId,
    staleTime: 60_000,
    retry: false,
  }).data;
}
