import type { BudgetWindowResponse, BudgetWindowResult } from '@/api/budgetWindow';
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
import { isV2ApiError } from '@/api/v2UserClient';
import type { RunStage } from '@/types/calculation';

/**
 * The Public API's economy and budget-window reports (`/v2/reports`). A
 * report compares a baseline and a reform simulation of one region; the
 * Public API creates both simulations, the report and its first run on
 * the country's current catalog version, and its runs calculate in the
 * simulation service. These routes need no credential: a user keeps a
 * report through `/v2/user-reports`.
 *
 * Reports never choose a dataset: each simulation uses its region's
 * default dataset in the catalog version it runs on, which comes from
 * PolicyEngine.py's release.
 */

type Schemas = components['schemas'];

export type V2ReportStatus = Schemas['ReportStatus'];
export type V2SimulationItem = Schemas['SimulationItem'];
export type V2RunError = Schemas['RunErrorItem'];
export type V2EconomyReportItem = Schemas['ReportItem'];
export type V2EconomyReportSummary = Schemas['ReportSummaryItem'];
export type V2EconomyReportRun = Schemas['ReportRunItem'];
type SimulationChoice = Schemas['SimulationChoice'];

/*
 * Budget-window reports, as the Public API's report routes answer them.
 * Written to the routes' contract until the Public API's OpenAPI document
 * declares them; they replace these once it does.
 */

/** One year of a budget-window run, with the report run that calculates it. */
export interface V2BudgetWindowYear {
  year: number;
  status: V2ReportStatus;
  stage: string | null;
  error: V2RunError | null;
  report_run_id: string | null;
}

/** One calculation of a budget window: a report run per year, a few at a time. */
export interface V2BudgetWindowRun {
  kind: 'budget_window';
  id: string;
  report_id: string;
  trigger: string;
  tax_benefit_model_version_id: string;
  policyengine_version: string | null;
  force: boolean;
  max_concurrent_years: number;
  status: V2ReportStatus;
  error: V2RunError | null;
  /** 0–100: the share of the window's years calculated. */
  progress: number;
  years: V2BudgetWindowYear[];
  created_at: string;
  completed_at: string | null;
}

export interface V2BudgetWindowReportSummary {
  kind: 'budget_window';
  id: string;
  country_id: string;
  start_year: number;
  window_size: number;
  options: Record<string, unknown>;
  created_at: string;
  baseline_simulation: V2SimulationItem;
  reform_simulation: V2SimulationItem;
  status: V2ReportStatus;
  run: V2BudgetWindowRun | null;
}

export interface V2BudgetWindowReportItem extends V2BudgetWindowReportSummary {
  /** The budget-window result once every year has succeeded, else null. */
  result: BudgetWindowResult | null;
}

/** A report as `GET /v2/reports/{id}` answers it: either kind. */
export type V2ReportItem = V2EconomyReportItem | V2BudgetWindowReportItem;
/** A report as the list route answers it: either kind, without its result. */
export type V2ReportSummary = V2EconomyReportSummary | V2BudgetWindowReportSummary;

interface BudgetWindowReportCreateBody {
  kind: 'budget_window';
  country_id: SimulationChoiceCountry;
  start_year: number;
  window_size: number;
  region_code: string;
  baseline: SimulationChoice;
  reform: SimulationChoice;
}
type SimulationChoiceCountry = Schemas['EconomyReportCreateRequest']['country_id'];

/**
 * Where the app holds a v2 policy ID, the name it gives current law: v2
 * has no current-law policy (a simulation without one runs current law),
 * but the report's views take the two policies as strings.
 */
export const V2_CURRENT_LAW_POLICY_ID = 'current-law';

/** A side of a report as the API takes it: a v2 policy, or `{}` for current law. */
export function simulationChoice(policyId: string | null | undefined): SimulationChoice {
  return policyId && policyId !== V2_CURRENT_LAW_POLICY_ID ? { policy_id: policyId } : {};
}

/** A simulation's policy as the app holds it: its v2 policy ID, or current law. */
export function simulationPolicyId(simulation: Pick<V2SimulationItem, 'policy_id'>): string {
  return simulation.policy_id ?? V2_CURRENT_LAW_POLICY_ID;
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
}

/** Submits an economy report for one year and answers it, with its first run started. */
export async function submitV2EconomyReport(
  {
    countryId,
    regionCode,
    baselinePolicyId,
    reformPolicyId,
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
        baseline: simulationChoice(baselinePolicyId),
        reform: simulationChoice(reformPolicyId),
      },
    })
  );
  return result.item;
}

/**
 * Submits a budget-window report: the same comparison calculated for each
 * year from `startYear`, `windowSize` years in all.
 */
export async function submitV2BudgetWindowReport(
  {
    countryId,
    regionCode,
    baselinePolicyId,
    reformPolicyId,
    startYear,
    windowSize,
  }: V2ReportRequest & { startYear: number; windowSize: number },
  client: PublicApiClient = createPublicApiClient()
): Promise<V2BudgetWindowReportItem> {
  const country = publicApiCountryId(countryId);
  const body: BudgetWindowReportCreateBody = {
    kind: 'budget_window',
    country_id: country,
    start_year: startYear,
    window_size: windowSize,
    region_code: regionCode,
    baseline: simulationChoice(baselinePolicyId),
    reform: simulationChoice(reformPolicyId),
  };
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      // The generated body is the economy kind's until the document declares this one.
      body: body as unknown as Schemas['EconomyReportCreateRequest'],
    })
  );
  return result.item as unknown as V2BudgetWindowReportItem;
}

/**
 * A report of either kind, with its newest run and, once that run
 * succeeded, its result. Reading a report that has no run (one migrated
 * from v1) starts its first run.
 */
export async function fetchV2Report(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2ReportItem> {
  const result = await requireResult(
    client.GET('/v2/reports/{report_id}', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
  return result.item as V2ReportItem;
}

/** The economy report migrated from a v1 report output; null when none was. */
export async function fetchV2ReportByLegacyNumber(
  countryId: string,
  legacyReportNumber: number,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem | null> {
  try {
    const result = await requireResult(
      client.GET('/v2/reports/by-legacy-number/{legacy_report_id}', {
        params: {
          path: { legacy_report_id: legacyReportNumber },
          query: { country_id: publicApiCountryId(countryId) },
        },
      })
    );
    return result.item;
  } catch (error) {
    if (isV2ApiError(error, 404)) {
      return null;
    }
    throw error;
  }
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
  return pages.flatMap((page) => page.items as V2ReportSummary[]);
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

/** The year a report is for: an economy report's, or a budget window's first. */
export function v2ReportYear(report: V2ReportSummary): number {
  return isBudgetWindowReport(report) ? report.start_year : report.year;
}

/** Where an economy report stands, as the report's page shows it. */
export interface V2EconomyReportState {
  status: 'pending' | 'complete' | 'error';
  /** The result in the shape the report's charts read, once complete. */
  output: SocietyWideReportOutput | null;
  /** The newest run's stage while it runs. */
  runStage?: RunStage;
  /** Why it failed, or could not start. */
  message?: string;
  /** When the newest run was created. */
  startedAt?: string;
}

/** Why a run failed, in words; its code when it gave no message. */
function runFailure(error: V2RunError | null | undefined): string {
  return error?.message || (error?.code ? `The calculation failed (${error.code}).` : '');
}

const NOT_RUN_MESSAGE =
  'The simulation service could not start this report on the current model version.';
const MISSING_RESULT_MESSAGE = 'The report finished without a result.';
const FAILED_MESSAGE = 'The calculation failed.';

/**
 * An economy report read by its ID, as the report's page shows it. Read
 * that way, a report with no run is one the simulation service could not
 * start (the read starts the first run of any other), so it reads as
 * failed.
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
        message: runFailure(report.run?.error) || FAILED_MESSAGE,
        startedAt,
      };
    case 'not_run':
      return { status: 'error', output: null, message: NOT_RUN_MESSAGE };
    default:
      return {
        status: 'pending',
        output: null,
        runStage: report.run?.stage ? { stage: report.run.stage } : undefined,
        startedAt,
      };
  }
}

/** Whether a report read by its ID is still calculating, so it is worth reading again. */
export function isV2ReportRunning(report: Pick<V2ReportSummary, 'status'>): boolean {
  return report.status === 'pending' || report.status === 'running';
}

/** "2026, 2027 (3 of 10 complete)": the years running, and how many are done. */
function budgetWindowProgressMessage(run: V2BudgetWindowRun): string {
  const running = run.years.filter((year) => year.status === 'running').map((year) => year.year);
  const done = run.years.filter((year) => year.status === 'succeeded').length;
  const total = run.years.length;
  return running.length > 0
    ? `Scoring ${running.join(', ')} (${done} of ${total} complete)`
    : `${done} of ${total} years complete`;
}

const yearsWith = (run: V2BudgetWindowRun | null, status: V2ReportStatus) =>
  (run?.years ?? []).filter((year) => year.status === status).map((year) => String(year.year));

/**
 * A budget-window report in the shape the budget-window views read (the
 * v1 route's response): computing until every year has succeeded, then
 * its result; failed when its run failed, or could not start.
 */
export function budgetWindowResponse(report: V2BudgetWindowReportItem): BudgetWindowResponse {
  const { run } = report;
  const years = {
    completed_years: yearsWith(run, 'succeeded'),
    computing_years: yearsWith(run, 'running'),
    queued_years: yearsWith(run, 'pending'),
  };
  if (report.status === 'succeeded' && report.result) {
    return { status: 'ok', result: report.result, progress: 100, ...years };
  }
  if (report.status === 'failed' || report.status === 'not_run' || report.status === 'succeeded') {
    const message =
      report.status === 'failed'
        ? runFailure(run?.error) || FAILED_MESSAGE
        : report.status === 'not_run'
          ? NOT_RUN_MESSAGE
          : MISSING_RESULT_MESSAGE;
    return { status: 'error', result: null, error: message, message, ...years };
  }
  return {
    status: 'computing',
    result: null,
    progress: run?.progress ?? 0,
    message: run ? budgetWindowProgressMessage(run) : null,
    ...years,
  };
}
