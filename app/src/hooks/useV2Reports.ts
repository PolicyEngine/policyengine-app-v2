import { useMemo } from 'react';
import {
  focusManager,
  useIsMutating,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryFunctionContext,
} from '@tanstack/react-query';
import {
  createPublicApiClient,
  isPublicApiCountryId,
  type PublicApiClient,
} from '@/api/publicApi/client';
import { asHouseholdReport, fetchV2HouseholdReport } from '@/api/v2HouseholdReports';
import {
  budgetWindowRequest,
  budgetWindowResponse,
  economyReportState,
  fetchNewestV2ReportRun,
  fetchV2Report,
  fetchV2ReportSummary,
  fetchV2WindowYear,
  isV2ReportCalculating,
  isV2ReportRunning,
  submitV2BudgetWindowReport,
  submitV2EconomyReport,
  V2_CURRENT_LAW_POLICY_ID,
  windowYearRun,
  windowYearState,
  type V2BudgetWindowReportItem,
  type V2EconomyReportItem,
  type V2EconomyReportState,
  type V2ReportItem,
} from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import type { PolledBudgetWindow } from '@/hooks/useBudgetWindow';
import type { ReportYearEconomy } from '@/hooks/useReportYearEconomy';
import { useV2SessionCredentials } from '@/libs/auth/useV2UserClient';
import { describeCalculationError } from '@/libs/flagship/calculationError';
import { comparisonReports, type V2Comparison } from '@/libs/flagship/comparisonReports';

/** How often a running economy report is read again. */
export const ECONOMY_POLL_MS = 3000;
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

export const v2ReportQueryKeys = {
  /** A report at one of its runs; at the run API v2 picks when none is named. */
  report: (countryId: string, reportId: string, runId: string | null = null) =>
    ['v2-report', countryId, reportId, runId] as const,
  /** One year of a budget window's report, in full, at one window run. */
  windowYear: (countryId: string, reportId: string, runId: string | null, year: number) =>
    ['v2-report-window-year', countryId, reportId, runId, year] as const,
  /** A comparison's economy report for one year, as a bill's page submits it. */
  year: (comparison: V2Comparison, year: number) =>
    ['v2-report-year', ...comparisonKeyParts(comparison), year] as const,
  /** A report's summary, as the list route answers it (useV2ReportSummary). */
  summary: (countryId: string, reportId: string) =>
    ['v2-report-summary', countryId, reportId] as const,
};

/**
 * The API v2 client for `/v2/reports` reads, sent as the session's user.
 * API v2 answers a read without a run ID with the requesting user's
 * newest recorded run, so a reader keeps seeing their own run rather than
 * a newer one someone else started; a read that names nobody would get
 * the newest succeeded run instead.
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
/**
 * A read repeated while a report calculates is tried again only while the
 * tab is shown. TanStack Query holds a retry until a hidden tab is shown
 * again, and the scheduled reads would wait on it; the next scheduled read
 * tries again instead, as API v1's repeated reads do. This is decided when
 * the read fails: a tab hidden during the retry's delay still holds it.
 */
const retryWhileShown =
  (retry: (failureCount: number, error: Error) => boolean) =>
  (failureCount: number, error: Error) =>
    focusManager.isFocused() && retry(failureCount, error);

const pollWhileRunning =
  (intervalMs: number) =>
  (query: { state: { data?: Pick<V2ReportItem, 'status'> } }): number | false =>
    query.state.data && isV2ReportRunning(query.state.data) ? intervalMs : false;

/** A report the page shows: an economy report, or a budget window's. */
export type V2PageReport = V2EconomyReportItem | V2BudgetWindowReportItem;

export interface V2ReportData {
  /** The report, once read. */
  report: V2PageReport | undefined;
  /** Where an economy report stands, as the page shows it; none for a budget window. */
  state: V2EconomyReportState | undefined;
  isLoading: boolean;
  /** Why it could not be read, while nothing has been. */
  error: Error | null;
  /** No economy or budget-window report has this ID in the country. */
  notFound: boolean;
  /** The kind of report read, whatever it is: a household report has a page of its own. */
  kind: V2ReportItem['kind'] | null;
  refetch: () => Promise<unknown>;
}

/**
 * The read every view of one report at one run shares (the page, and the
 * budget-window views of a budget window's page): read again while it
 * calculates, a budget window as often as on v1 (`pollIntervalMs`
 * overrides both). Each read names the run of the report last read, else
 * `runId` (without one, API v2 picks the run). So once trying a failed
 * window again puts the new run it started in place (useV2BudgetWindow),
 * the new run is what is read again.
 */
const v2ReportQuery = (
  countryId: string,
  reportId: string,
  {
    runId,
    pollIntervalMs,
    client,
  }: {
    /** The run to read; without one, API v2 picks the run. */
    runId: string | null;
    pollIntervalMs?: number;
    /** Reads as the session's user (useV2ReportClient). */
    client: PublicApiClient;
  }
) => ({
  queryKey: v2ReportQueryKeys.report(countryId, reportId, runId),
  queryFn: ({ client: queryClient, queryKey }: QueryFunctionContext) =>
    fetchV2Report(countryId, reportId, {
      runId: queryClient.getQueryData<V2ReportItem>(queryKey)?.run?.id ?? runId,
      client,
    }),
  refetchInterval: (query: { state: { data?: V2ReportItem } }) => {
    const report = query.state.data;
    if (!report || !isV2ReportCalculating(report)) {
      return false;
    }
    return (
      pollIntervalMs ?? (report.kind === 'budget_window' ? BUDGET_WINDOW_POLL_MS : ECONOMY_POLL_MS)
    );
  },
  // Read again while the tab is hidden too, so the page is current when
  // the reader comes back, as the API v1 reads are.
  refetchIntervalInBackground: true,
  retry: retryWhileShown(retryUnlessMissing),
  staleTime: 30_000,
});

/**
 * A v2 report by its ID at the run `runId` names (without one, the run
 * API v2 picks), read again while that run calculates: an economy
 * report, or a budget window's (whose years the page reads in full with
 * useV2WindowYearEconomies). Reading starts no run: a report with none
 * (one migrated from v1) reads as not calculated yet.
 */
export function useV2Report(
  countryId: string,
  reportId: string | undefined,
  { runId = null, pollIntervalMs }: { runId?: string | null; pollIntervalMs?: number } = {}
): V2ReportData {
  const client = useV2ReportClient();
  const query = useQuery({
    ...v2ReportQuery(countryId, reportId ?? '', { runId, pollIntervalMs, client }),
    enabled: !!reportId,
  });
  const read = query.data;
  const report = read?.kind === 'economy' || read?.kind === 'budget_window' ? read : undefined;
  // A failed refetch keeps what was read: only a report with nothing read counts as failed.
  const unloadedError = read ? null : (query.error as Error | null);
  return {
    report,
    state: report?.kind === 'economy' ? economyReportState(report) : undefined,
    isLoading: query.isLoading,
    error: unloadedError,
    notFound: (!!unloadedError && isMissing(unloadedError)) || (!!read && !report),
    kind: read?.kind ?? null,
    refetch: () => query.refetch(),
  };
}

/** What the budget-window views show for a report that is not a budget window. */
const NOT_A_WINDOW_MESSAGE = 'This report has no budget window.';

const windowResponse = (report: V2ReportItem): PolledBudgetWindow =>
  report.kind === 'budget_window'
    ? budgetWindowResponse(report)
    : { status: 'error', result: null, error: NOT_A_WINDOW_MESSAGE, message: NOT_A_WINDOW_MESSAGE };

/**
 * A budget window's report (`windowReportId`, the page's own, at the run
 * the page shows, `runId`), in the response shape the budget-window views
 * read, from the read the page shares. Nothing is read without one.
 * Inside a report page, trying a failed window again is the page's re-run
 * (ReportRerunContext), by the window's ID, which the page follows until
 * it switches; for a reader who may not re-run the report, it reads the
 * window again. Outside one, it submits its own comparison and years
 * again: API v2 finds the same report and, as its run failed, starts a
 * new run, which is then read (until the window is opened again, at the
 * run its link or saved report names). An answer naming another report
 * (one whose key changed, say on a dataset another release made the
 * default) is not the page's window, so the failure still shows, as it
 * does when the submission fails, which is not sent again. A window that
 * failed for a reason trying again cannot fix (describeCalculationError),
 * or could not be read, is read again instead. One submission at a time,
 * from whichever view asks.
 *
 * `isFetching` is true only while trying again (a submission, or the
 * page's re-run of a failed window), or reading a window nothing has been
 * read of: the views show those as calculating, and a failed window read
 * again while its started years finish (see isV2ReportCalculating) still
 * shows its failure. `isError` holds only while nothing has been read: a
 * window read before keeps what was read.
 */
export function useV2BudgetWindow(
  countryId: string,
  windowReportId: string | null,
  { enabled, runId = null }: { enabled: boolean; runId?: string | null }
) {
  const queryClient = useQueryClient();
  const client = useV2ReportClient();
  // Inside a report page, trying a failed window again is the page's re-run.
  const reportRerun = useReportRerun();
  const submissionKey = ['v2-budget-window-submission', countryId, windowReportId] as const;
  const submitting = useIsMutating({ mutationKey: submissionKey }) > 0;
  const submission = useMutation({
    mutationKey: submissionKey,
    // Only the request: the submission's second argument is its own API client.
    mutationFn: (request: Parameters<typeof submitV2BudgetWindowReport>[0]) =>
      submitV2BudgetWindowReport(request),
  });
  const query = useQuery<V2ReportItem, Error, PolledBudgetWindow>({
    ...v2ReportQuery(countryId, windowReportId ?? '', { runId, client }),
    enabled: enabled && !!windowReportId,
    select: windowResponse,
  });
  const refetch = async (): Promise<unknown> => {
    const queryKey = v2ReportQueryKeys.report(countryId, windowReportId ?? '', runId);
    const report = queryClient.getQueryData<V2ReportItem>(queryKey);
    const retryable =
      report?.kind === 'budget_window' &&
      report.status === 'failed' &&
      describeCalculationError(report.run?.error_message).retryable;
    if (retryable && reportRerun) {
      // By the window's ID, recorded for the reader, and followed by the
      // page until it switches: a refused re-run shows in the page's notice.
      // A reader who may not re-run it starts nothing.
      return reportRerun.canRerun
        ? reportRerun.rerun({ force: false }).catch(() => undefined)
        : query.refetch();
    }
    const request = retryable ? budgetWindowRequest(report) : undefined;
    if (!request) {
      return query.refetch();
    }
    if (queryClient.isMutating({ mutationKey: submissionKey }) > 0) {
      // Another view is trying again already.
      return undefined;
    }
    try {
      const submitted = await submission.mutateAsync(request);
      if (submitted.id === windowReportId) {
        // A read under way would answer the failed run over the new one.
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<V2ReportItem>(queryKey, submitted);
      }
      return submitted;
    } catch {
      // The failed window still shows, with its retry.
      return undefined;
    }
  };
  return {
    ...query,
    // A failed window shows as calculating while the page's re-run runs it again.
    isFetching:
      submitting ||
      (query.isFetching && query.data === undefined) ||
      (reportRerun?.state.status === 'running' && query.data?.status === 'error'),
    isError: query.isError && query.data === undefined,
    refetch,
  };
}

/** One year of a budget window's report, as the page shows it. */
export interface V2WindowYearEconomy extends ReportYearEconomy {
  /** Where the year stands, as the page's own year shows it; none without a window. */
  state: V2EconomyReportState | undefined;
  /** Why the year's result could not be read, when its run succeeded but the read failed. */
  readError: Error | null;
  /** Reads the year again, or tries the window again; answers when done. */
  retry: () => unknown;
  /**
   * When the year's run started calculating (epoch ms), while it
   * calculates: the window makes every year's run at once, so not when it
   * was made. None while it waits for a slot, or once it has finished.
   */
  startedAt?: number;
  /**
   * The year's run waits for one of the window's calculation slots (a
   * window calculates a few of its years at a time); it has no start time
   * yet.
   */
  queued: boolean;
  /**
   * The year read as an economy report under the window's ID, once read:
   * the Local areas tab finds or creates the year's local-area report from it.
   */
  report: V2EconomyReportItem | undefined;
}

/**
 * Years of a budget window's report, in full: each year asked for is
 * read (fetchV2WindowYear) at the window's run once that run says the
 * year succeeded, and kept, as a finished year does not change. Nothing
 * is read for a year still calculating or failed: the window's own read,
 * polled while it runs, says where each stands. A single year is not run
 * again on its own, so trying a failed year again tries the whole window
 * again (`retryWindow`); a year that could not be read is read again.
 */
export function useV2WindowYearEconomies({
  countryId,
  window: windowReport,
  years,
  retryWindow,
}: {
  countryId: string;
  window: V2BudgetWindowReportItem | undefined;
  years: string[];
  retryWindow: () => unknown;
}): Record<string, V2WindowYearEconomy> {
  const runId = windowReport?.run?.id ?? null;
  const results = useQueries({
    queries: years.map((year) => ({
      queryKey: v2ReportQueryKeys.windowYear(
        countryId,
        windowReport?.id ?? '',
        runId,
        Number(year)
      ),
      queryFn: () => fetchV2WindowYear(countryId, windowReport!.id, Number(year), runId),
      enabled:
        !!windowReport &&
        !!runId &&
        windowYearRun(windowReport, Number(year))?.status === 'succeeded',
      staleTime: Infinity,
      retry: retryUnlessMissing,
    })),
  });
  return Object.fromEntries(
    years.map((year, index) => {
      const query = results[index];
      const readError = query.isError && !query.data ? (query.error as Error) : null;
      const unread = !!readError;
      const state = windowReport
        ? windowYearState(windowReport, Number(year), query.data)
        : undefined;
      const status: ReportYearEconomy['status'] = !state ? 'idle' : unread ? 'error' : state.status;
      const yearRun = windowReport ? windowYearRun(windowReport, Number(year)) : undefined;
      const queued = !!windowReport?.run && (!yearRun || yearRun.status === 'pending');
      // The window makes every year's run at once, so another year's bar
      // counts from when its run started. Only a calculating year has a
      // start time: a waiting one has none yet, and a finished one's bar
      // only waits for its result to be read.
      const startedAt =
        yearRun?.status === 'running' && yearRun.started_at
          ? Date.parse(yearRun.started_at)
          : undefined;
      return [
        year,
        {
          output: state?.output ?? null,
          status,
          message: readError ? readError.message : state?.message,
          startedAt: Number.isFinite(startedAt) ? startedAt : undefined,
          state,
          readError,
          queued,
          retry: () => (unread ? query.refetch() : retryWindow()),
          report: query.data,
        },
      ];
    })
  );
}

/** One year's economy report of a comparison (useV2ReportYearEconomies). */
export interface V2ReportYearEconomy extends ReportYearEconomy {
  /** The year's report at the run read, once submitted or read. */
  report: V2EconomyReportItem | undefined;
}

/** When a report's run was made (epoch ms), while it calculates. */
function runMadeAt(state: ReturnType<typeof economyReportState> | undefined): number | undefined {
  const madeAt =
    state?.status === 'pending' && state.startedAt ? Date.parse(state.startedAt) : Number.NaN;
  return Number.isFinite(madeAt) ? madeAt : undefined;
}

/**
 * A comparison's economy report for each year asked for, in full, read
 * again while it runs (a bill's page asks for its run year). This
 * session's report of a year is read when it knows one; otherwise one is
 * submitted and kept for the session, with the run the submission
 * answered. Each read names that run: without one, API v2 answers the
 * report's newest run that succeeded, which after a model release is an
 * older version's until the run just started finishes. Each year answers
 * its report and, while its run calculates, when the run was made. Years
 * not asked for do not run. Trying a failed year again submits a new
 * report of it; a year that could not be read is read again.
 */
export function useV2ReportYearEconomies({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  region,
  years,
}: {
  countryId: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  /** The report's region, by catalog code. */
  region?: string;
  years: string[];
}): Record<string, V2ReportYearEconomy> {
  const comparison = v2Comparison(countryId, reformPolicyId ?? '', baselinePolicyId, region ?? '');
  const ready = !!reformPolicyId && !!baselinePolicyId && !!region;
  const results = useQueries({
    queries: years.map((year) => ({
      queryKey: v2ReportQueryKeys.year(comparison, Number(year)),
      queryFn: async (): Promise<V2EconomyReportItem> => {
        const known = comparisonReports.year(comparison, Number(year));
        const report = known
          ? await fetchV2Report(countryId, known.reportId, { runId: known.runId })
          : await submitV2EconomyReport({ ...comparison, year: Number(year) });
        if (report.kind !== 'economy') {
          throw new Error('The year’s report is not an economy report.');
        }
        comparisonReports.rememberYear(comparison, Number(year), {
          reportId: report.id,
          runId: report.run?.id ?? null,
        });
        return report;
      },
      enabled: ready,
      refetchInterval: pollWhileRunning(ECONOMY_POLL_MS),
      refetchIntervalInBackground: true,
      staleTime: Infinity,
      // Only a read is tried again: a failed submission may have reached
      // the API, and a second one would make a second report.
      retry: retryWhileShown(
        (failureCount: number, error: Error) =>
          !!comparisonReports.year(comparison, Number(year)) &&
          retryUnlessRefused(1)(failureCount, error)
      ),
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
          startedAt: runMadeAt(state),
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
 * A v2 report at one of its runs (`runId`), such as the run a saved
 * report's row in a list shows, or that a card of a published page names:
 * read by the report's ID with that run (`run_id`), under the key the
 * report's page reads the same run with. Read once, not again while it
 * calculates. Nothing is read without a run.
 */
export function v2ReportAtRunQuery(
  countryId: string,
  reportId: string | null | undefined,
  runId: string | null | undefined
) {
  return {
    queryKey: v2ReportQueryKeys.report(countryId, reportId ?? '', runId ?? null),
    queryFn: () => fetchV2Report(countryId, reportId!, { runId }),
    enabled: !!reportId && !!runId,
    staleTime: 60_000,
    retry: false,
  };
}

/** The same read of a report that is a household report; any other kind is an error. */
export const v2HouseholdReportAtRunQuery = (...run: Parameters<typeof v2ReportAtRunQuery>) => ({
  ...v2ReportAtRunQuery(...run),
  select: asHouseholdReport,
});

/**
 * Each succeeded run of a report that `runIds` names, for its "Run
 * history": read as the report's page reads the run it shows, under the
 * same key, and once only, since a succeeded run's result never changes.
 * Nothing is read without a report.
 */
export function useV2RunReads(countryId: string, reportId: string, runIds: readonly string[]) {
  const client = useV2ReportClient();
  const reads = useQueries({
    queries: runIds.map((runId) => ({
      ...v2ReportQuery(countryId, reportId, { runId, client }),
      enabled: !!reportId,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    })),
  });
  return new Map(runIds.map((runId, index) => [runId, reads[index]]));
}

/**
 * Each run of a household report that `runIds` names, for its "Run
 * history", with each side's calculated household. A read that fails is
 * not tried again: its run reads as unavailable until the page is reloaded.
 */
export function useV2HouseholdRunReads(
  countryId: string,
  reportId: string,
  runIds: readonly string[]
) {
  const reads = useQueries({
    queries: runIds.map((runId) => ({
      queryKey: ['v2-household-report-run', countryId, reportId, runId] as const,
      queryFn: ({ signal }: QueryFunctionContext) =>
        fetchV2HouseholdReport(countryId, reportId, { runId, signal }),
      enabled: !!reportId,
      // A succeeded run's result never changes: it is read once.
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  });
  return new Map(runIds.map((runId, index) => [runId, reads[index]]));
}

/** Reads a v2 report at one of its runs, as v2ReportAtRunQuery describes. */
export function useV2ReportAtRun(...run: Parameters<typeof v2ReportAtRunQuery>) {
  return useQuery(v2ReportAtRunQuery(...run));
}

/**
 * A v2 report's summary (its status, year, simulations and newest run,
 * without its result): the report's own fields, such as its year and
 * baseline, for a list of saved reports. Its run is the newest one, not a
 * saved report's. Listing never starts a report's first run. Nothing is
 * read without an ID.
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

/**
 * The newest run of a v2 report, whatever its status, for a link that
 * names none: a report saved only in this browser, linked by its own ID
 * without `?run=`. `runId` is null for a report with no run, and `kind`
 * says which page shows the report (a household report has its own).
 * `notFound` says the link opens no report: there is no such report, or
 * the v2 routes don't serve the country. Nothing is read without an ID.
 */
export function useNewestV2ReportRun(countryId: string, reportId: string | undefined) {
  const servedCountry = isPublicApiCountryId(countryId);
  const enabled = !!reportId && servedCountry;
  const query = useQuery({
    queryKey: ['v2-report-newest-run', countryId, reportId ?? ''] as const,
    queryFn: () => fetchNewestV2ReportRun(countryId, reportId!),
    enabled,
    // Read once each time the link opens: never again on focus, reconnect
    // or remount while the page is open, even after a failed read (where a
    // newer run someone else started would replace the run shown; only
    // "Try again" reads again), and dropped once it closes, so opening the
    // link again reads the newest run anew rather than an earlier answer.
    // `Infinity` would still read again once a read had failed.
    staleTime: 'static',
    gcTime: 0,
    retry: retryUnlessRefused(3),
  });
  const read = query.data;
  // A failed read again keeps what was read: only a run with nothing read
  // counts as failed. Only a direct refetch() reads again once a run is read.
  const unloadedError = read === undefined ? query.error : null;
  return {
    runId: read?.runId ?? null,
    kind: read?.kind ?? null,
    // Pending, not fetching: a first read held while offline, or while a
    // hidden tab holds its retry, is still loading.
    isLoading: enabled && query.isPending,
    notFound: (!!reportId && !servedCountry) || (!!unloadedError && isMissing(unloadedError)),
    error: unloadedError,
    refetch: () => query.refetch(),
  };
}
