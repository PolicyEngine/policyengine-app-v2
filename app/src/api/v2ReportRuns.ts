import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import { unknownVariablesOf, withoutUnknownVariables } from '@/api/v2HouseholdCalculations';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import {
  UnexpectedReportKindError,
  type V2BudgetWindowReportItem,
  type V2EconomyReportItem,
  type V2ReportItem,
} from '@/api/v2Reports';
import { failureMessage } from '@/api/v2UserClient';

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
): Promise<{ status: number; message: string | null; runId: string } | null> {
  const outcome = await call.catch(() => undefined);
  if (!outcome || !RUN_NAMING_STATUSES.includes(outcome.response.status)) {
    return null;
  }
  const body = outcome.error as { run_id?: unknown; message?: unknown } | undefined;
  return typeof body?.run_id === 'string'
    ? {
        status: outcome.response.status,
        message: typeof body.message === 'string' ? body.message : null,
        runId: body.run_id,
      }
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

export interface HouseholdRerunOptions extends RerunOptions {
  /**
   * The variables the new run calculates for each side: the ones the
   * report's page reads. None listed calculates every variable.
   */
  variables?: readonly string[];
}

/** Posts a re-run of a report, as `client`'s user. */
function postRerun(
  countryId: string,
  reportId: string,
  body: Schemas['ReportRerunRequest'],
  client: PublicApiClient
) {
  return client.POST('/v2/reports/{report_id}/runs', {
    params: {
      path: { report_id: reportId },
      query: { country_id: publicApiCountryId(countryId) },
    },
    body,
  });
}

/**
 * The report a posted re-run answered, with the run it ended on. An error
 * answer that names a run that exists throws RerunNamedRunError with it.
 */
async function answeredRerun(call: ReturnType<typeof postRerun>): Promise<V2ReportItem> {
  try {
    return (await requireResult(call)).item;
  } catch (error) {
    const named = await runNamedByRefusal(call);
    throw named
      ? new RerunNamedRunError(
          named.status,
          failureMessage(named.status, named.message),
          named.runId
        )
      : error;
  }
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
  // API v2's own defaults, written out: app v3 never asks for cliffs.
  const item = await answeredRerun(
    postRerun(countryId, reportId, { force, include_cliffs: false }, client)
  );
  if (item.kind === 'household') {
    throw new Error('API v2 answered a household report for an economy or budget-window re-run.');
  }
  return item;
}

/**
 * Runs a household report again on the versions API v2 runs now, as
 * rerunV2Report runs an economy report, calculating the variables listed
 * for each side (`variables`, as a new household report lists them). API
 * v2 calculates both sides again whether or not `force` is sent: `force`
 * only asks as an admin, so a reader below admin is refused. A page whose
 * model catalog is older than the model API v2 runs may list variables
 * that model no longer has: API v2 refuses them (422 `unknown_variables`),
 * so they are dropped and the re-run is posted again, as
 * submitV2HouseholdReport does.
 */
export async function rerunV2HouseholdReport(
  countryId: string,
  reportId: string,
  { force = false, variables = [] }: HouseholdRerunOptions = {},
  client: PublicApiClient = createPublicApiClient()
): Promise<V2HouseholdReportItem> {
  const post = (listed: readonly string[]) =>
    postRerun(
      countryId,
      reportId,
      { force, include_cliffs: false, ...(listed.length > 0 ? { variables: [...listed] } : {}) },
      client
    );
  const firstPost = post(variables);
  const known =
    variables.length > 0
      ? withoutUnknownVariables(variables, await unknownVariablesOf(firstPost))
      : null;
  const item = await answeredRerun(known ? post(known) : firstPost);
  if (item.kind !== 'household') {
    throw new UnexpectedReportKindError('household');
  }
  return item;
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
