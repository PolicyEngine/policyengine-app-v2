import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { V2BudgetWindowReportItem, V2EconomyReportItem } from '@/api/v2Reports';

/**
 * A report's runs on API v2's report routes
 * (`/v2/reports/{id}/runs`). Each run of a report is one calculation of
 * it on one country package and PolicyEngine.py version, and API v2 keeps
 * every run's results, so a report opened after a new model release still
 * shows the run it was read by until its reader runs it again.
 */

type Schemas = components['schemas'];

/** A country package version and the PolicyEngine.py version beside it. */
export type V2PackageVersions = Schemas['PackageVersionsItem'];
/** A report's runs, newest first, beside the versions API v2 runs now. */
export type V2ReportRunList = Schemas['ReportRunListResult'] | Schemas['BudgetWindowRunListResult'];
/** One run of a report's list: a report run, or a budget window's run. */
export type V2ListedRun = V2ReportRunList['items'][number];

/**
 * A re-run API v2 answered with an error that names a run, which exists:
 * one under way it would not start again beside (409), or one it started
 * but could not answer (502, the report unreadable at that run) or could
 * not record for the reader (503). The caller follows that run.
 */
export class RerunNamedRunError extends Error {
  readonly status: number;
  readonly runId: string;

  constructor(status: number, message: string, runId: string) {
    super(message);
    this.name = 'RerunNamedRunError';
    this.status = status;
    this.runId = runId;
  }
}

/** The answers of a re-run that may name a run, which exists. */
const RUN_NAMING_STATUSES = [409, 502, 503];

/** The run a refused re-run's answer names, if it names one that exists. */
async function runNamedByRefusal(
  call: Promise<{ error?: unknown; response: Response }>
): Promise<{ status: number; message: string; runId: string } | null> {
  const outcome = await call.catch(() => undefined);
  if (!outcome || !RUN_NAMING_STATUSES.includes(outcome.response.status)) {
    return null;
  }
  const body = outcome.error as { run_id?: unknown; message?: unknown } | undefined;
  return typeof body?.run_id === 'string'
    ? { status: outcome.response.status, message: String(body.message ?? ''), runId: body.run_id }
    : null;
}

export interface RerunOptions {
  /**
   * Calculate both simulations again even when runs on the current
   * versions exist. API v2 takes it only from admin users (401 without a
   * user credential, 403 below admin).
   */
  force?: boolean;
}

/**
 * Runs an economy or budget-window report again on the versions API v2
 * runs now, and answers the report with the run the request ended on: a
 * new run, or the one already pending, running or succeeded on those
 * versions, which the request joins. Sent with a user's credential, API
 * v2 records the run as that user's. An error answer that names a run
 * that exists (409, 502, 503) throws RerunNamedRunError with that run.
 */
export async function rerunV2Report(
  countryId: string,
  reportId: string,
  { force = false }: RerunOptions = {},
  client: PublicApiClient = createPublicApiClient()
): Promise<V2EconomyReportItem | V2BudgetWindowReportItem> {
  const call = client.POST('/v2/reports/{report_id}/runs', {
    params: {
      path: { report_id: reportId },
      query: { country_id: publicApiCountryId(countryId) },
    },
    // API v2's own defaults, written out: app v3 never asks for cliffs.
    body: { force, include_cliffs: false },
  });
  let result;
  try {
    result = await requireResult(call);
  } catch (error) {
    const named = await runNamedByRefusal(call);
    throw named ? new RerunNamedRunError(named.status, named.message, named.runId) : error;
  }
  if (result.item.kind === 'household') {
    throw new Error('API v2 answered a household report for an economy or budget-window re-run.');
  }
  return result.item;
}

/** Every run of a report, newest first, with the versions API v2 runs now. Starts no run. */
export async function listV2ReportRuns(
  countryId: string,
  reportId: string,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2ReportRunList> {
  return requireResult(
    client.GET('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
}
