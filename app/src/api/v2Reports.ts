import type { BudgetWindowResponse } from '@/api/budgetWindow';
import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import {
  societyWideOutputFromResult,
  type SocietyWideReportOutput,
} from '@/api/societyWideCalculation';
import type { RunStage } from '@/types/calculation';

/**
 * API v2's economy and budget-window reports (`/v2/reports`). A report
 * compares a baseline and a reform simulation of one region. Asked for,
 * the simulation service finds or creates the report and its two
 * simulations by what they compare, and its run on the versions API v2
 * runs now: an identical request ends on the same report and joins its
 * run, unless that run failed. A report keeps each run; a read names the
 * run it answers (`run_id`), or API v2 chooses. With the session's
 * credential, API v2 records each request for that user and answers the
 * user's own newest run and saved report's name; a user keeps a report
 * through `/v2/user-reports`.
 *
 * Reports never choose a dataset: each simulation uses its region's
 * default dataset in the catalog version it runs on, which comes from
 * .py's release.
 */

type Schemas = components['schemas'];

export type V2EconomyReportItem = Schemas['ReportItem'];
export type V2ReportStatus = V2EconomyReportItem['status'];
export type V2ReportSimulation = Schemas['ReportSimulationItem'];
export type V2EconomyReportSummary = Schemas['ReportSummaryItem'];
export type V2EconomyReportRun = Schemas['ReportRunItem'];
type PolicyChoice = Schemas['PolicyChoice'];
export type V2BudgetWindowReportItem = Schemas['BudgetWindowReportItem'];
export type V2BudgetWindowReportSummary = Schemas['BudgetWindowReportSummaryItem'];
export type V2BudgetWindowRun = Schemas['BudgetWindowRunItem'];
export type V2BudgetWindowYear = Schemas['BudgetWindowYearItem'];

/** A report as `GET /v2/reports/{id}` answers it: any kind, household reports included. */
export type V2ReportItem = Schemas['ReportDetailResult']['item'];
/** A report as the list route answers it: any kind, without its result. */
export type V2ReportSummary = Schemas['ReportListResult']['items'][number];

/** A submission answered with a report of the other kind: the API broke its contract. */
export class UnexpectedReportKindError extends Error {
  constructor(expected: V2ReportItem['kind']) {
    super(`API v2 answered a report that is not of the ${expected} kind.`);
    this.name = 'UnexpectedReportKindError';
  }
}

/**
 * Where the app holds a v2 policy ID, the name it gives current law: v2
 * has no current-law policy (a simulation without one runs current law),
 * but the report's views take the two policies as strings.
 */
export const V2_CURRENT_LAW_POLICY_ID = 'current-law';

/**
 * A side of a report as the API takes it: a v2 policy, or none for current
 * law, and the dynamic its simulation runs with, if any.
 */
export function policyChoice(
  policyId: string | null | undefined,
  dynamicId?: string | null
): PolicyChoice {
  return {
    ...(policyId && policyId !== V2_CURRENT_LAW_POLICY_ID ? { policy_id: policyId } : {}),
    ...(dynamicId ? { dynamic_id: dynamicId } : {}),
  };
}

/**
 * A simulation's policy as the app holds it: its v2 policy ID, or current
 * law. An economy report names both of its simulations; one it does not
 * name runs no policy, so it is held as current law too.
 */
export function simulationPolicyId(
  simulation: Pick<V2ReportSimulation, 'policy_id'> | null | undefined
): string {
  return simulation?.policy_id ?? V2_CURRENT_LAW_POLICY_ID;
}

/**
 * Whether a report runs current law and nothing else: no reform on its
 * baseline, and either no reform side (a household report of its baseline
 * alone) or one that also runs current law, with the same dynamic. Such an
 * economy report's two sides are one simulation, so nothing in it changes.
 */
export function runsCurrentLawAlone({
  baseline_simulation: baseline,
  reform_simulation: reform,
}: Record<
  'baseline_simulation' | 'reform_simulation',
  Pick<V2ReportSimulation, 'policy_id' | 'dynamic_id'> | null
>): boolean {
  const runsCurrentLaw = (simulation: Parameters<typeof simulationPolicyId>[0]) =>
    simulationPolicyId(simulation) === V2_CURRENT_LAW_POLICY_ID;
  return (
    runsCurrentLaw(baseline) &&
    (!reform ||
      (runsCurrentLaw(reform) && (reform.dynamic_id ?? null) === (baseline?.dynamic_id ?? null)))
  );
}

export function isBudgetWindowReport(
  report: V2ReportSummary
): report is V2BudgetWindowReportSummary {
  return report.kind === 'budget_window';
}

/** What a new report compares, in one region of the country's current catalog version. */
export interface V2ReportRequest {
  countryId: string;
  /** The region's catalog code: `us`, `state/ca`, `constituency/E14001063`. */
  regionCode: string;
  /** The baseline's v2 policy, or current law (V2_CURRENT_LAW_POLICY_ID, or none). */
  baselinePolicyId?: string | null;
  reformPolicyId: string;
  /**
   * The API v2 dynamic both sides run with, so the report compares the
   * policies under the same dynamics; with none, dynamic parameters keep
   * their current-law values.
   */
  dynamicId?: string | null;
}

/** Submits an economy report for one year and answers it, with its first run started. */
export async function submitV2EconomyReport(
  {
    countryId,
    regionCode,
    baselinePolicyId,
    reformPolicyId,
    dynamicId,
    year,
  }: V2ReportRequest & {
    year: number;
  },
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem> {
  const country = publicApiCountryId(countryId);
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'economy',
        country_id: country,
        year,
        region_code: regionCode,
        baseline: policyChoice(baselinePolicyId, dynamicId),
        reform: policyChoice(reformPolicyId, dynamicId),
        include_cliffs: false,
      },
    })
  );
  if (result.item.kind !== 'economy') {
    throw new UnexpectedReportKindError('economy');
  }
  return result.item;
}

/**
 * Submits a budget-window report: the same comparison calculated for each
 * year from `startYear` (the request's `year`), `windowSize` years in all.
 */
export async function submitV2BudgetWindowReport(
  {
    countryId,
    regionCode,
    baselinePolicyId,
    reformPolicyId,
    dynamicId,
    startYear,
    windowSize,
  }: V2ReportRequest & { startYear: number; windowSize: number },
  client: PublicApiClient = createPublicApiClient()
): Promise<V2BudgetWindowReportItem> {
  const country = publicApiCountryId(countryId);
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'budget_window',
        country_id: country,
        year: startYear,
        budget_window_size: windowSize,
        region_code: regionCode,
        baseline: policyChoice(baselinePolicyId, dynamicId),
        reform: policyChoice(reformPolicyId, dynamicId),
      },
    })
  );
  if (result.item.kind !== 'budget_window') {
    throw new UnexpectedReportKindError('budget_window');
  }
  return result.item;
}

/**
 * A report of any kind at one of its runs and, once that run succeeded,
 * its result. `runId` names the run; without one, API v2 answers the
 * requesting user's newest run of it, else its newest succeeded run, else
 * its newest run. A report with no run (one migrated from v1) answers
 * with none: reading starts no run. `year` reads one year of a budget
 * window instead (fetchV2WindowYear).
 */
export async function fetchV2Report(
  countryId: string,
  reportId: string,
  {
    runId,
    year,
    client = createPublicApiClient(),
  }: { runId?: string | null; year?: number; client?: PublicApiClient } = {}
): Promise<V2ReportItem> {
  const result = await requireResult(
    client.GET('/v2/reports/{report_id}', {
      params: {
        path: { report_id: reportId },
        query: {
          country_id: publicApiCountryId(countryId),
          ...(runId ? { run_id: runId } : {}),
          ...(year !== undefined ? { year } : {}),
        },
      },
    })
  );
  return result.item;
}

/** A report's kind and its newest run, as the list of its runs names them. */
export interface V2NewestReportRun {
  kind: 'economy' | 'budget_window' | 'household';
  /** Null for a report with no run. */
  runId: string | null;
}

/**
 * A report's newest run, whatever its status, from API v2's list of its
 * runs (newest first): an economy report's report run, or a budget
 * window's budget-window run, with the report's kind. A report that isn't
 * there answers 404. Listing starts no run.
 */
export async function fetchNewestV2ReportRun(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2NewestReportRun> {
  const runs = await requireResult(
    client.GET('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
  return { kind: runs.kind, runId: runs.items[0]?.id ?? null };
}

/**
 * One year of a budget window's report, in full: the window's report run
 * for that year in the window run `runId` names (or, without one, the
 * window run API v2 chooses as for any read), as an economy report under
 * the window's ID, with the year's result once that run has succeeded.
 */
export async function fetchV2WindowYear(
  countryId: string,
  windowReportId: string,
  year: number,
  runId: string | null | undefined,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem> {
  const report = await fetchV2Report(countryId, windowReportId, { runId, year, client });
  if (report.kind !== 'economy') {
    throw new UnexpectedReportKindError('economy');
  }
  return report;
}

/** A budget window's report run for one of its years, if its run has one. */
export function windowYearRun(
  windowReport: Pick<V2BudgetWindowReportItem, 'run'>,
  year: number
): V2BudgetWindowYear | undefined {
  return windowReport.run?.years.find((windowYear) => windowYear.year === year);
}

/**
 * What submits a budget window's report again: its own comparison and
 * years. API v2 finds the same report, and starts a new run when its last
 * one failed. None for a window that names no year or region.
 */
export function budgetWindowRequest(
  windowReport: V2BudgetWindowReportItem
): (V2ReportRequest & { startYear: number; windowSize: number }) | undefined {
  if (windowReport.year === null || !windowReport.region_code) {
    return undefined;
  }
  return {
    countryId: windowReport.country_id,
    regionCode: windowReport.region_code,
    baselinePolicyId: simulationPolicyId(windowReport.baseline_simulation),
    reformPolicyId: simulationPolicyId(windowReport.reform_simulation),
    // Both sides run with the same dynamic: the window names it again.
    dynamicId: windowReport.reform_simulation?.dynamic_id ?? null,
    startYear: windowReport.year,
    windowSize: windowReport.budget_window_size,
  };
}

/** The most reports the list route answers in one request. */
export const V2_REPORT_LIST_LIMIT = 25;

/**
 * The chosen reports of the country, each once, in the order asked and
 * without their results; unknown reports are left out. Listing never
 * starts a report's first run.
 */
export async function listV2Reports(
  countryId: string,
  reportIds: readonly string[],
  client: PublicApiClient = createPublicApiClient()
): Promise<V2ReportSummary[]> {
  const uniqueIds = [...new Set(reportIds)];
  const groups: string[][] = [];
  for (let start = 0; start < uniqueIds.length; start += V2_REPORT_LIST_LIMIT) {
    groups.push(uniqueIds.slice(start, start + V2_REPORT_LIST_LIMIT));
  }
  const country = publicApiCountryId(countryId);
  const pages = await Promise.all(
    groups.map((group) =>
      requireResult(
        client.GET('/v2/reports', {
          params: { query: { country_id: country, report_id: group } },
        })
      )
    )
  );
  return pages.flatMap((page) => page.items);
}

/** One report's summary, as the list route answers it; null when the country has none with that ID. */
export async function fetchV2ReportSummary(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2ReportSummary | null> {
  const [summary] = await listV2Reports(countryId, [reportId], client);
  return summary ?? null;
}

/** The year a report is for: an economy report's, or a budget window's first; unknown when it names none. */
export function v2ReportYear(report: Pick<V2ReportSummary, 'year'>): number | undefined {
  return report.year ?? undefined;
}

/** Where an economy report stands, as the report's page shows it. */
export interface V2EconomyReportState {
  status: 'pending' | 'complete' | 'error';
  /** The result in the shape the report's charts read, once complete. */
  output: SocietyWideReportOutput | null;
  /** The run's stage while it runs; API v2 reports none, so the bar shows no stage. */
  runStage?: RunStage;
  /** Why it failed, or that it has not been calculated. */
  message?: string;
  /** When the newest run was created. */
  startedAt?: string;
}

/** What a report with no run says: nothing has calculated it, so nothing failed. */
export const NOT_RUN_MESSAGE =
  'This report has not been calculated yet, on this or any earlier model version.';
/**
 * What a saved report with no current run says to its reader. Its report may
 * well have been calculated, so this doesn't say that it never was.
 */
export const NO_CURRENT_RUN_MESSAGE = 'This saved report has no results yet.';
const MISSING_RESULT_MESSAGE = 'The report finished without a result.';
const FAILED_MESSAGE = 'The calculation failed.';

/**
 * An economy report read by its ID, as the report's page shows it. A
 * report with no run (one the one-time migration created) has not been
 * calculated, since reading starts no run: it reads as an error that says
 * so.
 */
export function economyReportState(
  report: Pick<V2EconomyReportItem, 'status' | 'run' | 'result'>
): V2EconomyReportState {
  const startedAt = report.run?.created_at;
  switch (report.status) {
    case 'succeeded': {
      const output = report.result ? societyWideOutputFromResult(report.result) : null;
      return output
        ? { status: 'complete', output, startedAt }
        : { status: 'error', output: null, message: MISSING_RESULT_MESSAGE, startedAt };
    }
    case 'failed':
      return {
        status: 'error',
        output: null,
        message: report.run?.error_message || FAILED_MESSAGE,
        startedAt,
      };
    case 'not_run':
      return { status: 'error', output: null, message: NOT_RUN_MESSAGE };
    default:
      return { status: 'pending', output: null, startedAt };
  }
}

/**
 * Where one year of a budget window's report stands, as the report's page
 * shows it: the window's run for that year says whether it calculates,
 * failed or succeeded, and a succeeded year is complete once its result
 * has been read (`read`, fetchV2WindowYear's answer). A year the run has
 * not reached yet calculates; a window with no run has not been
 * calculated.
 */
export function windowYearState(
  windowReport: V2BudgetWindowReportItem,
  year: number,
  read: V2EconomyReportItem | undefined
): V2EconomyReportState {
  if (windowReport.status === 'not_run' || !windowReport.run) {
    return { status: 'error', output: null, message: NOT_RUN_MESSAGE };
  }
  const yearRun = windowYearRun(windowReport, year);
  // When the year's run was made, as a single-year report's bar counts.
  const startedAt = yearRun?.created_at ?? windowReport.run.created_at;
  if (yearRun?.status === 'failed') {
    return {
      status: 'error',
      output: null,
      message: yearRun.error_message || windowReport.run.error_message || FAILED_MESSAGE,
      startedAt,
    };
  }
  if (yearRun?.status === 'succeeded' && read) {
    return economyReportState(read);
  }
  return { status: 'pending', output: null, startedAt };
}

/**
 * Whether a report read by its ID may still change, so it is worth
 * reading again: its run calculates, or it is a budget window whose run
 * failed while some of its years still calculate (a failed year fails
 * only the years still waiting; those running finish).
 */
export function isV2ReportCalculating(report: V2ReportItem): boolean {
  return (
    isV2ReportRunning(report) ||
    (report.kind === 'budget_window' &&
      (report.run?.years ?? []).some(
        (windowYear) => windowYear.status === 'pending' || windowYear.status === 'running'
      ))
  );
}

/** Whether a report read by its ID is still calculating, so it is worth reading again. */
export function isV2ReportRunning(report: Pick<V2ReportSummary, 'status'>): boolean {
  return report.status === 'pending' || report.status === 'running';
}

/** "2026, 2027 (3 of 10 complete)": the years running, and how many are done. */
function budgetWindowProgressMessage(run: V2BudgetWindowRun, total: number): string {
  const running = run.years.filter((year) => year.status === 'running').map((year) => year.year);
  const done = run.years.filter((year) => year.status === 'succeeded').length;
  return running.length > 0
    ? `Scoring ${running.join(', ')} (${done} of ${total} complete)`
    : `${done} of ${total} years complete`;
}

/** The share of a window's years that succeeded, 0–100. */
function budgetWindowProgress(run: V2BudgetWindowRun | null, total: number): number {
  const done = (run?.years ?? []).filter((year) => year.status === 'succeeded').length;
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

const yearsWith = (run: V2BudgetWindowRun | null, status: V2ReportStatus) =>
  (run?.years ?? []).filter((year) => year.status === status).map((year) => String(year.year));

/**
 * A budget-window report in the shape the budget-window views read (the
 * v1 route's response): computing until every year has succeeded, then
 * its result; an error when its run failed, or it has not been calculated.
 */
export function budgetWindowResponse(report: V2BudgetWindowReportItem): BudgetWindowResponse {
  const { run } = report;
  const years = {
    completed_years: yearsWith(run, 'succeeded'),
    computing_years: yearsWith(run, 'running'),
    queued_years: yearsWith(run, 'pending'),
  };
  if (report.status === 'succeeded' && report.result) {
    return {
      status: 'ok',
      result: { ...report.result, kind: 'budgetWindow' },
      progress: 100,
      ...years,
    };
  }
  if (report.status === 'failed' || report.status === 'not_run' || report.status === 'succeeded') {
    const message =
      report.status === 'failed'
        ? run?.error_message || FAILED_MESSAGE
        : report.status === 'not_run'
          ? NOT_RUN_MESSAGE
          : MISSING_RESULT_MESSAGE;
    return { status: 'error', result: null, error: message, message, ...years };
  }
  const total = report.budget_window_size || run?.years.length || 0;
  return {
    status: 'computing',
    result: null,
    progress: budgetWindowProgress(run, total),
    message: run ? budgetWindowProgressMessage(run, total) : null,
    ...years,
  };
}
